"use client";

import { useRef, useState } from "react";
import Icon from "../ui/Icon";

export default function Listening({
  attempt,
  classCode,
  question,
  transcript,
  labels,
  playback = null,
  onPlaying = undefined,
  waiting = false,
}) {
  const audioBase = classCode
    ? "/api/classroom/" + classCode + "/" + attempt
    : "/api/attempts/" + attempt;
  const [complete, setComplete] = useState(Boolean(playback));
  const position = useRef(0);
  const [failed, setFailed] = useState(false);

  function choose(enabled) {
    setFailed(false);
    setComplete(enabled);
  }

  function remember(event) {
    const player = event.currentTarget;
    position.current = player.ended ? 0 : player.currentTime;
    try {
      sessionStorage.setItem("passly:programme:" + attempt, String(position.current));
    } catch {
      // The in-memory position still works when session storage is disabled.
    }
  }

  function resume(event) {
    const player = event.currentTarget;
    let seconds = position.current;
    try {
      seconds = Number(sessionStorage.getItem("passly:programme:" + attempt)) || seconds;
    } catch {
      // Storage is optional.
    }
    if (seconds > 0 && seconds < player.duration) player.currentTime = seconds;
  }

  return (
    <div className="grid min-w-0 gap-3 rounded-xl bg-tint p-4">
      {waiting && labels.audioClock && (
        <p className="text-sm font-bold text-secondary">{labels.audioClock}</p>
      )}
      {playback && (
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface p-1">
          {[true, false].map((enabled) => (
            <button
              type="button"
              key={String(enabled)}
              aria-pressed={complete === enabled}
              className="min-h-11 rounded-lg px-2 text-sm font-bold text-secondary aria-pressed:bg-primary aria-pressed:text-white"
              onClick={() => choose(enabled)}
            >
              {enabled ? playback.continuous : playback.individual}
            </button>
          ))}
        </div>
      )}
      {complete ? (
        <>
          <audio
            controls
            preload="metadata"
            className="w-full"
            aria-label={playback.continuous}
            src={audioBase + "/audio/complete"}
            onPlaying={onPlaying}
            onLoadedMetadata={resume}
            onTimeUpdate={remember}
            onEnded={remember}
            onError={() => setFailed(true)}
            onCanPlay={() => setFailed(false)}
          />
          <p className="text-sm text-muted">{playback.help}</p>
        </>
      ) : (
        <Clip
          key={question}
          audioBase={audioBase}
          question={question}
          labels={labels}
          transcript={transcript}
          onPlaying={onPlaying}
        />
      )}
      {complete && failed && <p role="alert">{labels.audioError}</p>}
    </div>
  );
}

function Clip({ audioBase, question, transcript, labels, onPlaying }) {
  const [plays, setPlays] = useState(0);
  const [failed, setFailed] = useState(false);
  const review = !!transcript;

  function finish(event) {
    const player = event.currentTarget;
    setPlays(plays + 1);
    if (!review && plays === 0) {
      player.currentTime = 0;
      player.play().catch(() => {
        /* Native controls remain available for manual replay. */
      });
    }
  }

  return (
    <>
      <div className="flex items-center gap-2 text-sm font-bold text-secondary" aria-live="polite">
        <Icon name="headphones" />
        {review || plays >= 2
          ? labels.replay
          : labels.listenTwice.replace("{n}", String(plays + 1))}
      </div>
      <audio
        controls
        preload={review ? "none" : "metadata"}
        className="w-full"
        aria-label={labels.replay}
        src={audioBase + "/audio/" + question}
        onPlaying={onPlaying}
        onEnded={finish}
        onError={() => setFailed(true)}
        onCanPlay={() => setFailed(false)}
      />
      {failed && <p role="alert">{labels.audioError}</p>}
      {review ? (
        <details>
          <summary className="font-bold">{labels.transcript}</summary>
          <p className="mt-2 whitespace-pre-line" lang="en">
            {transcript}
          </p>
        </details>
      ) : (
        <p className="text-sm text-muted">{labels.afterReview}</p>
      )}
    </>
  );
}
