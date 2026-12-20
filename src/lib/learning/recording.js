import { programmeAudio } from "./programme.js";
import { owned } from "./attempts.js";
import { permitted } from "../billing/access.js";
import { revision } from "../admin/catalogue.js";
import { RequestError } from "../request-error.js";

export async function recordingFor(id, question, owner, user) {
  const attempt = await owned(id, owner, user);
  if (!permitted(attempt, user)) throw new RequestError("Acceso restringido.", 403);
  return recordingData(attempt, question);
}

export async function recordingData(attempt, question) {
  const item = attempt.questions.find((q) => q.id === question);
  const complete = question === "complete" && attempt.playback;
  if (
    !["paper", "rehearsal", "recovery", "challenge"].includes(attempt.mode) ||
    (!complete && !item?.hasAudio)
  ) {
    throw new RequestError("Audio no disponible.", 404);
  }
  const paper = await revision(item?.audioRevision || attempt.revision);
  if (complete && paper.programme) return programmeAudio(paper);
  if (!item?.hasAudio) throw new RequestError("Audio no disponible.", 404);
  const source = item.trackId || item.audioFrom || question;
  const track = paper.questions.find((q) => q.id === source);
  if (!track?.audio) throw new RequestError("Audio no disponible.", 404);
  return Buffer.from(track.audio, "base64");
}
