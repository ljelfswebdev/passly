import { store, update } from "../db.js";
import { assertActive, check, collection, connections, control, periods } from "./control.js";
import { meta } from "./instagram.js";
import { attribution } from "./attribution.js";

const metrics = ["views", "reach", "saved", "shares"];
function count(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function redact(value) {
  return value
    .replace(/https?:\/\/\S+|\S*@\S+|\d[\d ()+.-]{5,}\d/gi, "…")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 450);
}

async function importComments(doc, rows, env, now) {
  const comments = [];
  for (const row of rows.slice(0, 10)) {
    if (
      !/^\d+$/.test(row.id) ||
      typeof row.text !== "string" ||
      !row.text.trim() ||
      String(row.from?.id) === env.PASSLY_INSTAGRAM_USER_ID
    )
      continue;
    comments.push({
      _id: String(row.id),
      closed: false,
      post: doc._id,
      title: doc.title,
      question: redact(row.text),
      created: now,
      updated: now,
      v: 1,
    });
  }
  if (!comments.length) return 0;
  return store().insertMissing(collection("comments", env), comments);
}

// Only published media belonging to this installation can be read. A bad
// metric or missing permission must not turn into a fictitious zero.
export async function syncInstagram(env, now, fetcher = fetch) {
  assertActive(await control(env), env);
  check(connections(env).instagram, "Instagram no está conectado.", 409);
  const deadline = Date.now() + 18000;
  const account = env.PASSLY_INSTAGRAM_USER_ID;
  async function read(path) {
    assertActive(await control(env), env);
    return meta(path, env, fetcher, deadline);
  }
  const user = await read(account + "?fields=followers_count");
  check(count(user.followers_count), "Instagram no devolvió el número de seguidores.", 502);
  const day = periods(now).day;
  const followers = collection("followers", env);
  await store().insertMissing(followers, [
    { _id: day, account, created: now, v: 1, total: user.followers_count },
  ]);
  await update(followers, day, (d) => ({
    ...d,
    account,
    created: now,
    total: user.followers_count,
  }));
  const posts = await store().list(
    collection("drafts", env),
    { kind: "social", state: "posted" },
    "updated",
    12,
  );
  let failures = 0;
  let received = 0;
  let refreshed = 0;
  const jobs = [];
  for (const doc of posts) {
    if (!/^\d+$/.test(doc.publishedId)) continue;
    jobs.push(async () => {
      const path = doc.publishedId + "/insights?metric=";
      // Some media types support only a subset of the engagement metrics.
      let result;
      try {
        result = await read(path + metrics.join(","));
      } catch {
        result = await read(path + "views,reach");
        failures++;
      }
      const values = {};
      for (const item of result.data || []) {
        const n = item.values?.[0]?.value ?? item.total_value?.value;
        if (metrics.includes(item.name) && count(n)) values[item.name] = n;
      }
      check(Object.keys(values).length);
      const name = collection("insights", env);
      const row = {
        _id: doc._id,
        updated: now,
        title: doc.title,
        design: doc.design || "image",
        focus: doc.focus,
        ...values,
      };
      await store().insertMissing(name, [{ ...row, v: 1 }]);
      await update(name, row._id, () => row);
      refreshed++;
    });
    jobs.push(async () => {
      const result = await read(doc.publishedId + "/comments?fields=id,text,from&limit=10");
      check(Array.isArray(result.data));
      const imported = await importComments(doc, result.data, env, now);
      received += imported;
    });
  }
  async function worker() {
    while (jobs.length) {
      const job = jobs.shift();
      try {
        await job();
      } catch {
        failures++;
      }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  return { refreshed, received, failures };
}

export async function performance(env) {
  const [accounts, media, traffic] = await Promise.all([
    store().list(
      collection("followers", env),
      { account: env.PASSLY_INSTAGRAM_USER_ID || "" },
      "created",
      8,
    ),
    store().list(collection("insights", env), {}, "updated", 60),
    attribution(env),
  ]);
  const byCode = new Map(traffic.map((row) => [row.code, row]));
  const ranked = media
    .map((item) => {
      const sales = byCode.get(item._id);
      const rate =
        item.reach > 0 && count(item.saved) && count(item.shares)
          ? (item.saved + item.shares) / item.reach
          : null;
      return {
        ...item,
        rate,
        buyers: sales?.buyers || 0,
        signups: sales?.signups || 0,
        hits: sales?.hits || 0,
      };
    })
    .sort(
      (a, b) =>
        b.buyers - a.buyers ||
        b.signups - a.signups ||
        (b.rate ?? -1) - (a.rate ?? -1) ||
        (b.views || 0) - (a.views || 0),
    );
  const best = ranked.find(
    (item) => item.buyers || item.signups || (item.reach >= 50 && item.rate > 0),
  );
  return {
    followers: accounts[0]?.total ?? null,
    asOf: accounts[0]?._id,
    change: accounts.length > 1 ? accounts[0].total - accounts.at(-1).total : null,
    since: accounts.at(-1)?._id,
    traffic,
    ranked,
    best: best ? { design: best.design, focus: best.focus, title: best.title } : null,
  };
}
