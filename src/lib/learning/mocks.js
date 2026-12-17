// A published set can be incomplete while the editor is updating its papers.
export function mockExams(profiles, papers) {
  return profiles.flatMap((profile) => {
    const items = papers.filter((paper) => paper.mock && paper.routes.includes(profile.id));
    const groups = Map.groupBy(items, (paper) => paper.mock);
    return Array.from(groups, ([title, parts]) => {
      const ordered = parts.toSorted((a, b) => a.component - b.component);
      if (ordered.length !== profile.parts.length || ordered.some((p, i) => p.component !== i))
        return null;
      return {
        profile,
        title,
        parts: ordered,
        minutes: ordered.reduce((sum, p) => sum + p.minutes, 0),
      };
    }).filter(Boolean);
  });
}

// Component numbers differ by certificate. A2 combines two skills in its first paper.
export function paperSkills(paper, profile) {
  if (["support", "vocabulary", "recall"].includes(paper.training))
    return [paper.training === "support" ? "support" : "vocabulary"];
  if (paper.hasAudio) return ["listening"];
  const section = profile?.parts[paper.component]?.[0] || paper.title;
  const skills = [];
  if (/reading/i.test(section)) skills.push("reading");
  if (/writing/i.test(section)) skills.push("writing");
  if (/listening/i.test(section)) skills.push("listening");
  if (/speaking/i.test(section)) skills.push("speaking");
  if (/use of english/i.test(section)) skills.push("use-of-english");
  if (paper.mock || skills.length < 2) return skills;
  // Standalone exercises can cover just one half of a combined paper.
  if (skills.includes("writing")) {
    if (/^writing\b/i.test(paper.title)) return ["writing"];
    if (/^reading\s*·/i.test(paper.title)) return ["reading"];
  }
  if (
    skills.includes("use-of-english") &&
    /^(key word transformations|use of english|open cloze|word formation)\b/i.test(paper.title)
  )
    return ["use-of-english"];
  return skills;
}

export function examProgress(data, history) {
  const exams = mockExams(data.profiles, data.papers);
  const parts = new Set(data.papers.filter((paper) => paper.mock).map((paper) => paper.id));
  const submitted = history.filter((a) => a.submitted);
  const finished = new Set(submitted.filter((a) => a.mode === "paper").map((a) => a.source));
  const attempts = exams.map((exam) => ({
    ...exam,
    completed: exam.parts.filter((p) => finished.has(p.id)).length,
    next: exam.parts.find((p) => !finished.has(p.id)),
  }));
  return {
    parts,
    finished,
    activities: submitted.filter((a) => a.mode !== "paper" || !parts.has(a.source)).length,
    complete: attempts.filter((exam) => !exam.next),
    partial: attempts.filter((exam) => exam.completed && exam.next),
  };
}
