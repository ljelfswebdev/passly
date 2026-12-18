import { readFile } from "node:fs/promises";
import { join } from "node:path";
import Carousel from "@/components/admin/marketing/Carousel";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { session } from "@/lib/auth";
import { can } from "@/lib/admin/definitions";
import { collection } from "@/lib/marketing/control";
import { originalFile } from "@/lib/marketing/originals";
import { shareable } from "@/lib/marketing/instagram";
import { store } from "@/lib/db";

// Static instances of the site's DM Sans font. ImageResponse cannot load WOFF2.
async function fonts() {
  const [medium, heavy] = await Promise.all([
    readFile(join(process.cwd(), "src/fonts/DM-Sans-550.ttf")),
    readFile(join(process.cwd(), "src/fonts/DM-Sans-900.ttf")),
  ]);
  return [
    { name: "DM Sans", data: medium, weight: 500, style: "normal" },
    { name: "DM Sans", data: heavy, weight: 900, style: "normal" },
  ];
}

function cardText(value) {
  // Avoid remote emoji lookups when rendering a private draft.
  return value.replace(/[^\p{Script=Latin}\p{M}\p{N}\p{P}\p{Zs}+=]/gu, "").trim();
}

function Graphic({ draft }) {
  const title = cardText(draft.title);
  const tip = cardText(draft.card || "");
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        backgroundColor: "#f5f7ff",
        color: "#132748",
        padding: 76,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            fontSize: 62,
            fontWeight: 700,
            letterSpacing: -3,
          }}
        >
          <svg width="82" height="82" viewBox="0 -3 44 44">
            <path fill="#ff6335" d="M2 7Q11 7 20 15V37Q12 31 2 31Z" />
            <path fill="#2755c6" d="M23 15Q30 8 42 7V31Q32 31 23 37Z" />
            <path fill="#ff6335" d="M12 1Q19 2 24 8L21 12Q17 8 12 6Z" />
          </svg>
          <span style={{ marginLeft: 14 }}>Passly</span>
        </div>
        <div
          style={{
            display: "flex",
            padding: "15px 26px",
            backgroundColor: "#e0e8ff",
            borderRadius: 40,
            fontSize: 32,
            color: "#244ebc",
          }}
        >
          {cardText(draft.focus || "English").slice(0, 24)}
        </div>
      </div>
      <div
        style={{ display: "flex", flexGrow: 1, flexDirection: "column", justifyContent: "center" }}
      >
        <div
          style={{
            display: "flex",
            width: 112,
            height: 14,
            backgroundColor: "#ff6335",
            marginBottom: 44,
          }}
        />
        <div
          style={{
            display: "flex",
            fontSize: title.length > 44 ? 76 : 98,
            letterSpacing: -2,
            lineHeight: 1.06,
            fontWeight: 700,
            wordBreak: "break-word",
          }}
        >
          {title}
        </div>
        {tip && (
          <div
            style={{
              display: "flex",
              marginTop: 55,
              padding: 52,
              backgroundColor: "#234fc0",
              color: "#fff",
              fontSize: tip.length > 100 ? 46 : 59,
              borderRadius: 36,
              lineHeight: 1.22,
              wordBreak: "break-word",
            }}
          >
            {tip}
          </div>
        )}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderTop: "2px solid #c4d2fa",
          paddingTop: 30,
          fontSize: 32,
        }}
      >
        <span>Passly Inglés</span>
        <span>Preparación independiente</span>
      </div>
    </div>
  );
}

export async function GET(request, { params }) {
  const { id } = await params;
  const query = new URL(request.url).searchParams;
  const ticket = query.get("ticket");
  const slide = query.get("slide") ?? "1";
  const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
  const missing = () => new Response(null, { status: 404, headers });
  if (!/^[a-f0-9-]{36}$/.test(id)) return missing();
  if (!ticket && !can((await session()).user, "settings")) return missing();
  const doc = await store().get(collection("drafts"), id);
  if (
    doc?.kind !== "social" ||
    doc.design === "reel" ||
    (ticket && !shareable(doc, ticket, Date.now()))
  )
    return missing();
  if (slide !== "1" && !(slide === "2" && doc.design)) return missing();
  const respond = (jpeg) =>
    new Response(jpeg, { headers: { ...headers, "Content-Type": "image/jpeg" } });
  if (doc.originals) {
    const file = await originalFile(doc, Number(slide) - 1);
    return file ? respond(file) : missing();
  }
  const size = { width: 1080, height: 1350 };
  const image = doc.design
    ? new ImageResponse(
        <Carousel
          draft={{ ...doc, focus: cardText(doc.focus || "").slice(0, 24) }}
          reveal={slide === "2"}
        />,
        { ...size, fonts: await fonts() },
      )
    : new ImageResponse(<Graphic draft={doc} />, size);
  const jpeg = await sharp(Buffer.from(await image.arrayBuffer()))
    .jpeg({ quality: 92 })
    .toBuffer();
  return respond(jpeg);
}
