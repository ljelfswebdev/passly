// Before an adventure pack is published the original catalogue still has
// its quick games. Reuse the labels from that installation's own CMS.
export function playCopy(site) {
  if (site.adventures) return site.adventures.copy;
  const { juniors: j, studio: s, guest } = site.fields;
  if (!j) return null;
  return {
    play: j.play,
    continue: guest.resume,
    played: j.games,
    collect: j.paint,
    try: j.reset,
    fixed: s?.done,
    correct: s?.done,
    check: j.reveal || j.play,
    next: s?.next,
    exit: j.title,
    finish: s?.done,
    done: s?.done || j.title,
    again: s?.again || j.reset,
    unseen: s?.points,
    assisted: s?.support,
    self: j.said,
    model: s?.listen,
    partner: j.spoken,
    retry: j.reset,
    detail: j.showAll,
    skip: s?.next,
    help: j.help,
  };
}
