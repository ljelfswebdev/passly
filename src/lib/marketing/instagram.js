import { randomBytes, timingSafeEqual } from "node:crypto";
import { store } from "../db.js";
import { assertActive, check, collection, connections, control, number } from "./control.js";
import { record } from "./records.js";

const graph = "https://graph.instagram.com/v27.0";

export async function meta(path, env, fetcher, deadline, body = undefined) {
  const remaining = deadline - Date.now();
  check(remaining > 0, "Instagram tardó demasiado en responder.", 502);
  const res = await fetcher(graph + "/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + env.PASSLY_INSTAGRAM_TOKEN,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(Math.min(12000, remaining)),
    redirect: "error",
    cache: "no-store",
  });
  check(res.ok, "Instagram no pudo confirmar la publicación.", 502);
  return res.json();
}

export function shareable(doc, ticket, now) {
  return (
    doc?.kind === "social" &&
    doc.state === "posting" &&
    doc.expires > now &&
    typeof ticket === "string" &&
    /^[a-f0-9]{64}$/.test(ticket) &&
    typeof doc.ticket === "string" &&
    doc.ticket.length === 64 &&
    timingSafeEqual(Buffer.from(ticket), Buffer.from(doc.ticket))
  );
}

// Only this explicit admin action can share a reviewed image with Meta.
// Scheduled generation never receives the capability to publish.
export async function instagram(
  actor,
  input,
  env,
  now,
  fetcher = fetch,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
) {
  check(actor?.role === "admin", "Acceso restringido.", 403);
  assertActive(await control(env), env);
  check(connections(env).instagram, "Instagram no está conectado.", 409);
  const version = number(input.version, Number.MAX_SAFE_INTEGER, 1);
  const doc = await record("drafts", input.id, env, version);
  check(
    input.confirmed === true &&
      doc.kind === "social" &&
      doc.state === "approved" &&
      doc.body.length <= 2200,
  );
  const drafts = collection("drafts", env);
  const ticket = randomBytes(32).toString("hex");
  const claim = await store().save(
    drafts,
    { ...doc, state: "posting", ticket, expires: now + 600000, updated: now },
    version,
  );
  const account = env.PASSLY_INSTAGRAM_USER_ID;
  const reel = doc.design === "reel";
  const path = reel ? "/api/marketing/reels/" : "/api/marketing/instagram/";
  const image = new URL(path + doc._id, env.NEXT_PUBLIC_SITE_URL);
  image.searchParams.set("ticket", ticket);
  let publishStarted = false;
  let publishedId = "";
  const deadline = Date.now() + 95000;
  async function prepare(body) {
    const container = await meta(account + "/media", env, fetcher, deadline, body);
    check(/^\d+$/.test(container.id), "Instagram no pudo preparar la publicación.", 502);
    let status = "";
    for (let i = 0; i < (reel ? 18 : 4); i++) {
      if (i) await wait(reel ? 4500 : 3000);
      const data = await meta(container.id + "?fields=status_code", env, fetcher, deadline);
      status = data.status_code;
      if (status !== "IN_PROGRESS") break;
    }
    check(status === "FINISHED", "Instagram no pudo preparar la publicación.", 502);
    return container.id;
  }
  try {
    let creation;
    if (reel) {
      creation = await prepare({ media_type: "REELS", video_url: image.href, caption: doc.body });
    } else if (doc.design) {
      const children = [];
      for (const slide of ["1", "2"]) {
        image.searchParams.set("slide", slide);
        children.push(await prepare({ image_url: image.href, is_carousel_item: true }));
      }
      creation = await prepare({ media_type: "CAROUSEL", children, caption: doc.body });
    } else {
      creation = await prepare({ image_url: image.href, caption: doc.body });
    }
    assertActive(await control(env), env);
    await record("drafts", doc._id, env, claim.v);
    publishStarted = true;
    const post = await meta(account + "/media_publish", env, fetcher, deadline, {
      creation_id: creation,
    });
    check(/^\d+$/.test(post.id), "Instagram no pudo confirmar la publicación.", 502);
    publishedId = post.id;
  } finally {
    // A timeout after media_publish is ambiguous. Require verification before retry.
    const state = publishedId ? "posted" : publishStarted ? "uncertain" : "approved";
    await store().save(
      drafts,
      { ...doc, state, publishedId, updated: now, reviewer: actor._id },
      claim.v,
    );
  }
  return { ok: true };
}
