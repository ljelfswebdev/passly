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
  cue = null,
  studio = null,
  onPlaying = undefined,
  waiting = false,
  junior = undefined,
}) {
  const audioBase = classCode
    ? "/api/classroom/" + classCode + "/" + attempt
    : "/api/attempts/" + attempt;
  const [complete, setComplete] = useState(Boolean(playback));
  const programme = useRef(null);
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
            ref={programme}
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
          junior={junior}
          key={question}
          cue={cue}
          studio={studio}
          audioBase={audioBase}
          question={question}
          labels={labels}
          transcript={transcript}
          onPlaying={onPlaying}
        />
      )}
      {complete && failed && <RetryAudio audio={programme} labels={labels} />}
    </div>
  );
}

function RetryAudio({ audio, labels }) {
  return (
    <div className="grid justify-items-start gap-2">
      <p role="alert">{labels.audioError}</p>
      <button
        type="button"
        className="btn btn-primary-outline btn-small"
        onClick={() => audio.current?.load()}
      >
        <Icon name="repeat" />
        {labels.replay}
      </button>
    </div>
  );
}

function Clip({ junior, audioBase, question, transcript, labels, onPlaying, studio, cue }) {
  const audio = useRef(null);
  const playingCue = useRef(false);
  const [loop, setLoop] = useState(false);
  const [speed, setSpeed] = useState(1);
  const focus = transcript && cue && transcript.includes(cue.text) ? cue : null;
  const offset = focus ? transcript.indexOf(focus.text) : -1;
  async function replay() {
    if (!focus) return;
    const el = audio.current;
    playingCue.current = true;
    el.currentTime = focus.from;
    try {
      await el.play();
    } catch {
      setFailed(true);
    }
  }
  function limit() {
    if (!playingCue.current || !focus) return;
    const el = audio.current;
    if (el.currentTime >= focus.to || el.ended) {
      if (loop) replay();
      else {
        playingCue.current = false;
        el.pause();
      }
    }
  }
  const [plays, setPlays] = useState(0);
  const [failed, setFailed] = useState(false);
  const review = !!transcript;

  function playClip(rate) {
    window.speechSynthesis?.cancel();
    const player = audio.current;
    player.currentTime = 0;
    player.playbackRate = rate;
    player.play().catch(() => setFailed(true));
  }
  function finish(event) {
    if (playingCue.current) {
      limit();
      return;
    }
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
      {junior && (
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary grow" type="button" onClick={() => playClip(1)}>
            <Icon name="play" /> {junior.voice}
          </button>
          {junior.slow && (
            <button
              type="button"
              className="btn btn-primary-outline grow"
              onClick={() => playClip(0.8)}
            >
              <span aria-hidden="true">🐢</span>
              {junior.slow}
            </button>
          )}
        </div>
      )}
      <div className="flex items-center gap-2 text-sm font-bold text-secondary" aria-live="polite">
        <Icon name="headphones" />
        {review || plays >= 2
          ? labels.replay
          : labels.listenTwice.replace("{n}", String(plays + 1))}
      </div>
      <audio
        controls
        ref={audio}
        onTimeUpdate={limit}
        onPause={(e) => {
          if (!e.currentTarget.ended) playingCue.current = false;
        }}
        preload={review ? "none" : "metadata"}
        className="w-full"
        aria-label={labels.replay}
        src={audioBase + "/audio/" + question}
        onPlaying={onPlaying}
        onEnded={finish}
        onError={() => setFailed(true)}
        onCanPlay={() => setFailed(false)}
      />
      {failed && <RetryAudio audio={audio} labels={labels} />}
      {studio && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold">{studio.speed}</span>
          {[0.75, 1, 1.25].map((rate) => (
            <button
              type="button"
              key={rate}
              className="min-h-11 rounded-lg bg-surface px-3 font-bold aria-pressed:bg-brand aria-pressed:text-white"
              aria-pressed={speed === rate}
              onClick={() => {
                audio.current.playbackRate = rate;
                setSpeed(rate);
              }}
            >
              {rate}×
            </button>
          ))}
        </div>
      )}
      {studio && focus && (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" className="btn btn-primary btn-small" onClick={replay}>
              <Icon name="headphones" />
              {studio.cue}
            </button>
            <label className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} />
              {studio.repeat}
            </label>
          </div>
          {focus.text !== transcript && (
            <p lang="en" className="rounded-xl bg-surface p-3 font-semibold">
              {focus.text}
            </p>
          )}
        </div>
      )}
      {review ? (
        <details>
          <summary className="font-bold">{labels.transcript}</summary>
          <p className="mt-2 whitespace-pre-line" lang="en">
            {focus ? (
              <>
                {transcript.slice(0, offset)}
                <mark className="bg-tertiary/25 font-bold text-primary">{focus.text}</mark>
                {transcript.slice(offset + focus.text.length)}
              </>
            ) : (
              transcript
            )}
          </p>
        </details>
      ) : (
        !junior && <p className="text-sm text-muted">{labels.afterReview}</p>
      )}
    </>
  );
}
