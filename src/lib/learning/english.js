// Only expand unambiguous contractions. Pair ambiguous 's / 'd with
// an actual accepted form, never conflate two different full auxiliaries.
const forms = {
  "i'm": "i am",
  "you're": "you are",
  "we're": "we are",
  "they're": "they are",
  "i've": "i have",
  "you've": "you have",
  "we've": "we have",
  "they've": "they have",
  "can't": "can not",
  cannot: "can not",
  "won't": "will not",
  "shan't": "shall not",
  "isn't": "is not",
  "aren't": "are not",
  "wasn't": "was not",
  "weren't": "were not",
  "haven't": "have not",
  "hasn't": "has not",
  "hadn't": "had not",
  "don't": "do not",
  "doesn't": "does not",
  "didn't": "did not",
  "wouldn't": "would not",
  "couldn't": "could not",
  "shouldn't": "should not",
  "mustn't": "must not",
  "needn't": "need not",
  "let's": "let us",
};
function words(text) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‘’ʼ´\u0060]/gu, "'")
    .replace(/\s*'\s*/gu, "'")
    .replace(/[.!?…]+$/u, "")
    .replace(/,(?!\d)/gu, " ")
    .trim()
    .split(/\s+/u)
    .flatMap((word) => {
      if (Object.hasOwn(forms, word)) return forms[word].split(" ");
      const future = word.match(/^(i|you|he|she|it|we|they|there|that|who)'ll$/u);
      if (future) return [future[1], "will"];
      return [word];
    });
}
function contracted(short, full, i) {
  const m = short.match(
    /^(i|you|he|she|it|we|they|there|that|what|where|who|when|how|why|here)'([sd])$/u,
  );
  if (!m || m[1] !== full[i] || !full[i + 2]) return false;
  if (m[2] === "d")
    return ["would", "had"].includes(full[i + 1]) && /^(i|you|he|she|it|we|they)$/.test(m[1]);
  if (["i", "you", "we", "they"].includes(m[1])) return false;
  if (full[i + 1] === "is") return true;
  // "He's got a bike" is fine. "He's a bike" cannot mean "he has a bike".
  if (full[i + 1] !== "has") return false;
  let j = i + 2;
  while (
    [
      "already",
      "just",
      "never",
      "ever",
      "also",
      "not",
      "always",
      "only",
      "recently",
      "finally",
    ].includes(full[j])
  )
    j++;
  return /^(?:[a-z]+ed|[a-z]+en|got|gone|done|had|read|made|met|lost|left|built|heard|found|sent|said|put|cut|bought|brought|told|paid|known|seen|come|become|run|won|sat|stood|slept|spent|kept|taught|caught|thought|felt|sold|understood|learnt|hurt|swum|sung|begun|drunk|worn|flown|grown|shown|drawn|held|dealt|led|let|set|cost|shut|hit|fed|ridden|rung|forgotten)$/.test(
    full[j],
  );
}
export function sameEnglish(value, accepted) {
  const a = words(value.trim()),
    b = words(accepted.trim());
  if (!a[0] || !b[0]) return false;
  let i = 0,
    j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else if (contracted(a[i], b, j)) {
      i++;
      j += 2;
    } else if (contracted(b[j], a, i)) {
      i += 2;
      j++;
    } else return false;
  }
  return i === a.length && j === b.length;
}
export function translationHint(value, accepted) {
  const tokens = words(value.trim());
  const negative = (a) => a.includes("not") || a.includes("never");
  if (accepted.every((a) => negative(words(a)) !== negative(tokens)))
    return "Revisa la negación. Cambia el sentido de la frase.";
  if (
    tokens.some((x) =>
      /^(im|ive|youre|dont|doesnt|didnt|isnt|arent|hasnt|havent|cant|couldnt)$/.test(x),
    )
  )
    return "Comprueba el apóstrofo de la contracción o escribe las dos palabras completas.";
  return "Compara tu frase con el ejemplo. Si tu versión también es válida, puedes avisar al equipo.";
}
