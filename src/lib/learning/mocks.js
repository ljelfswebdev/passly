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
