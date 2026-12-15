import { RequestError } from "../request-error.js";

// Each independently encoded clip uses MPEG-2 Layer III mono, 24 kHz, 32 kbps,
// without tags, padding or a bit reservoir. A frame is exactly 24 ms / 96 bytes.
const frameBytes = 96;
const framesPerMinute = 2500;
const silence = Buffer.alloc(frameBytes);
silence.writeUInt32BE(0xfff344c4);

function verify(condition) {
  if (!condition) throw new RequestError("Programa de audio no válido.", 422);
}

function decode(encoded) {
  verify(
    typeof encoded === "string" &&
      encoded.length > 0 &&
      encoded.length <= 1800000 &&
      encoded.length % 128 === 0 &&
      /^[a-zA-Z0-9+/]+$/.test(encoded),
  );
  const bytes = Buffer.from(encoded, "base64");
  for (let i = 0; i < bytes.length; i += frameBytes) {
    verify(bytes.readUInt32BE(i) === 0xfff344c4 && bytes[i + 4] === 0);
  }
  return bytes;
}

// The imported sequence refers only to tracks in this immutable paper. Keep
// pauses as frame counts and reuse the same buffer for both plays of a track.
export function programmeParts(paper) {
  const { cues, order } = paper.programme;
  verify(paper.mock && paper.minutes <= 60);
  verify(Array.isArray(cues) && cues.length > 0 && cues.length <= 80);
  verify(Array.isArray(order) && order.length > 0 && order.length <= 512);
  const expected = paper.minutes * framesPerMinute * frameBytes;
  const tracks = new Map();
  for (const q of paper.questions) {
    verify(q.audio || q.audioFrom);
    if (q.audio) tracks.set(q.id, decode(q.audio));
  }
  const narration = cues.map(decode);
  const plays = new Map();
  let total = 0;
  const parts = order.map((item) => {
    let part;
    if (typeof item === "string") {
      part = tracks.get(item);
      verify(part);
      plays.set(item, (plays.get(item) || 0) + 1);
      total += part.length;
    } else if (Number.isInteger(item)) {
      part = narration[item];
      verify(part);
      total += part.length;
    } else {
      verify(
        Number.isInteger(item?.frames) &&
          item.frames > 0 &&
          item.frames <= framesPerMinute * 5 &&
          Object.keys(item).length === 1,
      );
      part = item.frames * frameBytes;
      total += part;
    }
    verify(total <= expected);
    return part;
  });
  verify(total === expected && tracks.size > 0);
  for (const id of tracks.keys()) verify(plays.get(id) === 2);
  return parts;
}

export function programmeAudio(paper) {
  const parts = programmeParts(paper);
  const data = Buffer.allocUnsafe(paper.minutes * framesPerMinute * frameBytes);
  let offset = 0;
  for (const part of parts) {
    if (typeof part === "number") {
      data.fill(silence, offset, offset + part);
      offset += part;
    } else {
      offset += part.copy(data, offset);
    }
  }
  return data;
}
