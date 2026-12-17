"use client";

import { useEffect, useState } from "react";
import Icon from "../ui/Icon";

function narration(text) {
  // The visual markers help on screen but interrupt spoken sentences.
  return text
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "")
    .replace(/\b\d+\s*·\s*/u, "")
    .replaceAll("___", " … ")
    .replace(/[·→]/gu, ", ")
    .replace(/\s+/gu, " ")
    .trim();
}

export function speak(text, lang, fail, slowly = false) {
  const engine = window.speechSynthesis;
  const words = narration(text);
  if (!engine || !window.SpeechSynthesisUtterance || !words) {
    fail?.();
    return;
  }
  const voices = engine
    .getVoices()
    .filter((v) => v.lang.replace("_", "-").toLowerCase() === lang.toLowerCase());
  const voice = new SpeechSynthesisUtterance(words);
  voice.lang = lang;
  const preferred =
    voices.find((v) => /enhanced|premium|natural/i.test(v.name)) ??
    voices.find((v) => v.default) ??
    voices[0];
  if (preferred) voice.voice = preferred;
  voice.rate = slowly ? 0.66 : lang === "en-GB" ? 0.85 : 0.93;
  voice.onerror = (event) => {
    if (!["canceled", "interrupted"].includes(event.error)) fail?.();
  };
  engine.cancel();
  engine.speak(voice);
}

export default function Voice({ text, english = false, copy }) {
  const [failed, fail] = useState(false);
  useEffect(() => () => window.speechSynthesis?.cancel(), [text]);
  function listen(slow) {
    fail(false);
    speak(text, english ? "en-GB" : "es-ES", () => fail(true), slow);
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="junior-voice" onClick={() => listen(false)}>
        <Icon name={english ? "play" : "headphones"} />
        {english ? copy.voice : copy.help}
      </button>
      {english && copy.slow && (
        <button type="button" className="junior-voice" onClick={() => listen(true)}>
          <span aria-hidden="true">🐢</span>
          {copy.slow}
        </button>
      )}
      {failed && (
        <small role="status">
          {copy.unavailable} · {text}
        </small>
      )}
    </div>
  );
}
