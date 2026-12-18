import { join } from "node:path";
import { createCanvas, GlobalFonts, Path2D } from "@napi-rs/canvas";
import { examColors } from "./palette.js";

export const width = 1080;
export const height = 1920;
export const fps = 30;
export const duration = 14;
export const countdown = 2.5;
export const reveal = countdown + 5;
const ink = "#101330";
const white = "#FFFDF4";
const orange = "#FF7044";
const mint = "#65FFBB";
const turn = Math.PI * 2;
const clamp = (n) => Math.min(1, Math.max(0, n));
const ease = (n) => 1 - (1 - clamp(n)) ** 3;
const pop = (n) => 1 + 2.65 * (clamp(n) - 1) ** 3 + 1.65 * (clamp(n) - 1) ** 2;

function box(ctx, x, y, w, h, radius, fill, stroke = 0) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = stroke;
    ctx.stroke();
  }
}

function circle(ctx, x, y, r, color, stroke = 0) {
  box(ctx, x - r, y - r, 2 * r, 2 * r, r, color, stroke);
}

function sticker(ctx, path, color) {
  ctx.fillStyle = color;
  ctx.fill(new Path2D(path));
}

function place(ctx, x, y, scale, angle, paint) {
  if (scale <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  paint();
  ctx.restore();
}

function text(ctx, value, x, y, size, color, maxWidth, light = false) {
  ctx.font = size + "px " + (light ? "PasslyMedium" : "PasslyHeavy");
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(value, x, y, maxWidth);
}

// Measure once and keep word wrapping stable through animated transforms.
function paragraph(ctx, value, w, h, size, light = false) {
  let lines;
  while (size >= 26) {
    ctx.font = size + "px " + (light ? "PasslyMedium" : "PasslyHeavy");
    lines = [];
    let line = "";
    for (const word of value.split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (line && ctx.measureText(next).width > w) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
    if (lines.length * size * 1.14 <= h) break;
    size -= 2;
  }
  return (x, y, color) => {
    lines.forEach((line, i) =>
      text(ctx, line, x, y + (i - (lines.length - 1) / 2) * size * 1.14, size, color, w, light),
    );
  };
}

function dial(ctx, t, accent) {
  const solved = t >= reveal;
  box(ctx, -27, -241, 54, 80, 12, ink);
  box(ctx, -73, -273, 146, 63, 20, orange, 13);
  place(ctx, 150, -164, 1, 0.72, () => box(ctx, -38, -23, 76, 46, 14, white, 11));
  circle(ctx, 0, 15, 206, ink);
  circle(ctx, 0, 0, 205, accent, 14);
  circle(ctx, 0, 0, 171, white, 11);
  ctx.lineCap = "round";
  for (let i = 0; i < 12; i++) {
    place(ctx, 0, 0, 1, (i * turn) / 12, () => box(ctx, -5, -158, 10, 22, 5, ink));
  }
  place(ctx, 0, -8, 1, ((t - countdown) * turn) / 5, () => {
    box(ctx, -9, -115, 18, 115, 8, orange);
  });
  circle(ctx, 0, -8, 15, ink);
  for (const sign of [-1, 1]) {
    const x = sign * 65;
    if (solved || t % 2.85 > 2.73) {
      ctx.beginPath();
      ctx.arc(x, 12, 23, Math.PI, turn);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 14;
      ctx.stroke();
    } else {
      box(ctx, x - 16, -31, 32, 63, 16, ink);
      circle(ctx, x - 4, -16, 6, white);
    }
    box(ctx, x - 26, 42, 52, 17, 9, "#FF988A");
  }
  sticker(ctx, "M-40 43 Q0 54 40 43 C35 116 -35 116 -40 43Z", ink);
  sticker(ctx, "M-22 76 Q0 58 22 76 Q0 99 -22 76Z", orange);
}

function spark(ctx, x, y, size, angle, color) {
  place(ctx, x, y, size, angle, () =>
    sticker(ctx, "M0 -1 Q0 0 0.82 0 Q0 0 0 1 Q0 0 -0.82 0 Q0 0 0 -1Z", color),
  );
}

function backdrop(base) {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  const shade = ctx.createLinearGradient(0, 0, 360, height);
  shade.addColorStop(0, ink);
  shade.addColorStop(0.52, base);
  shade.addColorStop(1, ink);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
  for (let x = 0; x < width; x += 49) {
    for (let y = 0; y < height; y += 49) circle(ctx, x, y, 2.5, "#FFFFFF23");
  }
  place(ctx, 80, 178, 1.7, 0, () => {
    sticker(ctx, "M2 7Q11 7 20 15V37Q12 31 2 31Z M12 1Q19 2 24 8L21 12Q17 8 12 6Z", orange);
    sticker(ctx, "M23 15Q30 8 42 7V31Q32 31 23 37Z", white);
  });
  text(ctx, "Passly", 247, 216, 56, white, 180);
  return canvas;
}

function confetti(ctx, elapsed, accent) {
  if (elapsed < 0 || elapsed > 2.6) return;
  for (let i = 0; i < 62; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const speed = 175 + ((i * 349) % 587);
    const x = 540 + side * (575 - elapsed * speed);
    const y =
      1100 + ((i * 41) % 250) - elapsed * (950 + ((i * 259) % 941)) + elapsed * elapsed * 849;
    place(ctx, x, y, 1, (elapsed * speed) / 47 + i, () =>
      box(ctx, -8, -18, 16, 36, 5, [orange, accent, mint, white][i % 4]),
    );
  }
}

let registered = false;
export function animation(draft) {
  if (!registered) {
    const heavy = GlobalFonts.registerFromPath(
      join(process.cwd(), "src/fonts/DM-Sans-900.ttf"),
      "PasslyHeavy",
    );
    const medium = GlobalFonts.registerFromPath(
      join(process.cwd(), "src/fonts/DM-Sans-550.ttf"),
      "PasslyMedium",
    );
    if (!heavy || !medium) throw Error("Reel fonts missing");
    registered = true;
  }
  const [base, accent] = examColors(draft.focus);
  const background = backdrop(base);
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  const title = paragraph(ctx, draft.title, 605, 213, 86);
  const sentence = paragraph(ctx, draft.card, 797, 246, 83);
  const completed = paragraph(
    ctx,
    draft.card.replace(/_{2,}/, () => draft.answer),
    797,
    246,
    83,
  );
  const explanation = paragraph(ctx, draft.explanation, 784, 220, 50, true);
  const correct = draft.options.indexOf(draft.answer);
  return (frame) => {
    const t = frame / fps;
    const elapsed = t - reveal;
    const solved = elapsed >= 0;
    const shrink = ease((t - 0.75) / 0.68);
    const shift = ease(elapsed / 0.53);
    ctx.drawImage(background, 0, 0);
    box(ctx, 670, 177, 298, 77, 39, white);
    text(ctx, draft.focus || "English", 819, 217, 39, ink, 255);
    for (let i = 0; i < 14; i++) {
      const x = i % 2 ? 990 + 35 * Math.sin(t + i) : 40 + 24 * Math.sin(t + i);
      spark(
        ctx,
        x,
        330 + ((i * 263) % 1380),
        19 + 11 * Math.cos(t * 3 + i),
        t + i,
        i % 3 ? accent : white,
      );
    }
    const scale = 1.42 - 0.96 * shrink;
    place(
      ctx,
      521 + 305 * shrink,
      719 - 272 * shrink + 10 * Math.sin(5 * t),
      scale * (1 + 0.04 * Math.sin(4 * t)),
      0.11 * Math.sin(t * 5),
      () => {
        dial(ctx, t, solved ? mint : accent);
      },
    );
    if (shrink < 1) {
      place(ctx, 515, 1190, (1 - shrink) * (1 + 0.03 * Math.sin(7 * t)), -0.065, () => {
        text(ctx, "¿Te la sabes?", 0, -28, 115, white, 891);
        box(ctx, -342, 75, 684, 119, 60, accent, 8);
        text(ctx, "5 SEGUNDOS", 0, 139, 69, ink, 598);
      });
    }
    place(ctx, 370, 439, shrink, 0, () => title(0, 0, white));
    place(ctx, 514, 739, pop((t - 0.95) / 0.43), -0.025 + shift * 0.025, () => {
      box(ctx, -446, -151, 892, 321, 54, ink);
      box(ctx, -446, -158, 892, 313, 54, accent, 7);
      if (elapsed > 0.48) completed(0, 0, ink);
      else sentence(0, 0, ink);
    });
    for (let i = 0; i < 3; i++) {
      const selected = solved && i === correct;
      const exit = solved && !selected ? ease(elapsed / 0.27) : 0;
      if (exit === 1) continue;
      const y = 1012 + i * 151 - (selected ? shift * i * 151 : 0);
      const slide = ease((t - 1.32 - i * 0.16) / 0.42);
      const bounce = selected ? 0.045 * Math.sin(clamp(elapsed / 0.47) * Math.PI) : 0;
      place(ctx, 514 + (1 - slide) * 1140 - exit * 1170, y, 1 + bounce, 0, () => {
        box(ctx, -441, -61, 882, 136, 66, ink);
        box(ctx, -441, -65, 882, 128, 64, selected ? mint : white, 6);
        circle(ctx, -366, 0, 47, ink);
        text(ctx, "ABC"[i], -366, 2, 53, selected ? mint : accent, 73);
        text(ctx, draft.options[i], 3, 1, 62, ink, 588);
        if (selected) sticker(ctx, "M326 -2 L341 -17 L358 0 L396 -38 L410 -23 L358 31Z", ink);
      });
    }
    if (!solved && t >= 1.96) {
      const remaining = Math.min(5, reveal - t);
      const pulse = 1 + 0.12 * (remaining % 1) ** 5;
      place(ctx, 509, 1489, ease((t - 1.96) / 0.35), 0, () => {
        box(ctx, -418, -16, 697, 32, 16, ink);
        box(
          ctx,
          -418,
          -16,
          Math.max(1, (697 * remaining) / 5),
          32,
          16,
          remaining > 2 ? accent : orange,
        );
        place(ctx, 371, 0, pulse, 0, () => {
          circle(ctx, 0, 0, 59, remaining > 2 ? accent : orange, 6);
          text(ctx, String(Math.ceil(remaining)), 0, 3, 71, ink, 90);
        });
      });
    }
    if (solved) {
      place(ctx, 514, 1288, pop((elapsed - 0.32) / 0.42), 0, () => {
        box(ctx, -441, -174, 882, 350, 46, ink, 6);
        text(ctx, "¿POR QUÉ?", 0, -109, 42, mint, 570);
        explanation(0, 30, white);
      });
      place(ctx, 516, 1545, pop((elapsed - 1.15) / 0.45), -0.025, () => {
        box(ctx, -365, -52, 730, 104, 52, mint, 6);
        text(ctx, "Practica gratis en Passly", 0, 2, 51, ink, 658);
      });
      confetti(ctx, elapsed, accent);
    }
    return canvas.data();
  };
}
