export function linkedBlock(question) {
  if (question.block) return question.block;
  const sections = {
    meaning: "use",
    use: "use",
    form: "form",
    time: "contrast",
    contrast: "contrast",
  };
  return Object.hasOwn(sections, question.objective) ? sections[question.objective] : "form";
}
