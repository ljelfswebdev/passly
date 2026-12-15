export const initialTimer = {
  mode: "study",
  study: 25,
  rest: 5,
  minutes: 25,
  left: 1500,
  until: null,
};
export const validMinutes = (m) => Number.isInteger(m) && m >= 1 && m <= 1440;
export function setMinutes(t, minutes, mode = t.mode) {
  if (!validMinutes(minutes) || !["study", "rest"].includes(mode)) return t;
  return { ...t, mode, [mode]: minutes, minutes, left: minutes * 60, until: null };
}
export function remaining(t, now = Date.now()) {
  return t.until ? Math.max(0, Math.ceil((t.until - now) / 1000)) : t.left;
}
export function restoreTimer(saved, now = Date.now()) {
  if (!saved || !validMinutes(saved.minutes)) return initialTimer;
  const mode = saved.mode === "rest" || (!saved.mode && saved.minutes === 5) ? "rest" : "study";
  const base = setMinutes(
    {
      ...initialTimer,
      study: validMinutes(saved.study) ? saved.study : 25,
      rest: validMinutes(saved.rest) ? saved.rest : 5,
    },
    saved.minutes,
    mode,
  );
  if (
    !Number.isInteger(saved.left) ||
    saved.left < 0 ||
    saved.left > base.left ||
    (saved.until !== null &&
      (!Number.isFinite(saved.until) || saved.until > now + base.left * 1000))
  )
    return base;
  const left = remaining(saved, now);
  return { ...base, left, until: left ? saved.until : null };
}
export function time(t) {
  const minutes = Math.floor(t.left / 60);
  const pad = (n) => String(n).padStart(2, "0");
  return (
    (minutes >= 60 ? Math.floor(minutes / 60) + ":" : "") +
    pad(minutes % 60) +
    ":" +
    pad(t.left % 60)
  );
}
