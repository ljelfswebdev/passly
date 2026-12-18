import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import ffmpeg from "@ffmpeg-installer/ffmpeg";
import { animation, width, height, fps, duration, countdown, reveal } from "./reel-art.js";

const sampleRate = 48000;

// Short filtered noise bursts for the card slides, stopwatch ticks and confetti.
function effects() {
  const samples = new Int16Array(sampleRate * duration);
  let seed = 1731;
  function burst(time, seconds, volume, smooth) {
    const start = Math.round(time * sampleRate);
    const count = Math.round(seconds * sampleRate);
    let noise = 0;
    for (let i = 0; i < count; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      noise += (seed / 2147483648 - 1 - noise) * smooth;
      const envelope = Math.min(1, (15 * i) / count) * (1 - i / count) ** 2;
      samples[start + i] += Math.round(volume * noise * envelope);
    }
  }
  burst(0.85, 0.48, 28000, 0.045);
  for (let i = 0; i < 3; i++) burst(1.6 + i * 0.16, 0.115, 24000, 0.13);
  for (let i = 0; i < 5; i++) {
    burst(countdown + i, 0.048, 13700, 0.66);
    burst(countdown + i + 0.04, 0.031, 8600, 0.32);
  }
  burst(reveal, 0.35, 30000, 0.08);
  for (let i = 0; i < 17; i++) burst(reveal + 0.12 + i * 0.037, 0.03, 6500, 0.85);
  burst(reveal + 1.24, 0.18, 16000, 0.17);
  return Buffer.from(samples.buffer);
}

export async function renderReel(doc) {
  const draw = animation(doc);
  const dir = await mkdtemp(join(process.env.PASSLY_TMP || tmpdir(), "passly-reel-"));
  const output = join(dir, "reel.mp4");
  const sound = join(dir, "effects.pcm");
  try {
    await writeFile(sound, effects());
    const args = [
      "-hide_banner",
      "-loglevel",
      "error",
      "-f",
      "rawvideo",
      "-pixel_format",
      "rgba",
      "-video_size",
      width + "x" + height,
      "-framerate",
      String(fps),
      "-i",
      "pipe:0",
      "-f",
      "s16le",
      "-ar",
      String(sampleRate),
      "-ac",
      "1",
      "-i",
      sound,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-threads",
      "2",
      "-crf",
      "20",
      "-maxrate",
      "1800k",
      "-bufsize",
      "2400k",
      "-pix_fmt",
      "yuv420p",
      "-g",
      "60",
      "-c:a",
      "aac",
      "-b:a",
      "96k",
      "-movflags",
      "+faststart",
      output,
    ];
    const encoder = spawn(ffmpeg.path, args, { stdio: ["pipe", "ignore", "pipe"], timeout: 85000 });
    let diagnostic = "";
    encoder.stderr.on("data", (chunk) => {
      diagnostic = (diagnostic + chunk).slice(-500);
    });
    const closed = once(encoder, "close");
    async function* frames() {
      for (let i = 0; i < duration * fps; i++) {
        yield draw(i);
      }
    }
    try {
      const [[code]] = await Promise.all([closed, pipeline(frames(), encoder.stdin)]);
      if (code !== 0) throw Error("Reel encoder failed: " + diagnostic);
      return await readFile(output);
    } finally {
      if (encoder.exitCode === null) encoder.kill();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
