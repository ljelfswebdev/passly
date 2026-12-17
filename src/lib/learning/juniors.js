export const juniorLevels = {
  Starters: "Pre A1 Starters",
  Movers: "A1 Movers",
  Flyers: "A2 Flyers",
};

export const juniorRoutes = Object.keys(juniorLevels).map(
  (name) => "cambridge-" + name.toLowerCase(),
);

export const isJunior = (route) => juniorRoutes.includes(route);

export const palette = {
  red: "#f05259",
  blue: "#3384ec",
  green: "#35ba73",
  yellow: "#ffda3d",
  purple: "#9761d9",
  orange: "#ff9334",
  pink: "#ff90c4",
  brown: "#985838",
};
export const dinosaurParts = ["head", "body", "tail", "feet", "spots"];

export function wordPath(size, from, to) {
  const dx = (to % size) - (from % size);
  const dy = Math.floor(to / size) - Math.floor(from / size);
  if (dx && dy && Math.abs(dx) !== Math.abs(dy)) return [];
  const step = Math.sign(dx) + Math.sign(dy) * size;
  return Array.from(
    { length: Math.max(Math.abs(dx), Math.abs(dy)) + 1 },
    (_, i) => from + step * i,
  );
}

export function inGrid(grid, word) {
  const letters = grid.join("");
  const n = grid.length;
  return [...letters].some(
    (letter, start) =>
      letter === word[0] &&
      [1, n, n + 1, n - 1, -1, -n, -n - 1, 1 - n].some((step) => {
        const end = start + step * (word.length - 1);
        if (end < 0 || end >= letters.length) return false;
        return (
          wordPath(n, start, end)
            .map((i) => letters[i])
            .join("") === word
        );
      }),
  );
}
