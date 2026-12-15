const paths = {
  play: "M6 4v16l13-8z",
  headphones:
    "M3 14v-2a9 9 0 0 1 18 0v2M3 14a2 2 0 0 1 2-2h2v9H5a2 2 0 0 1-2-2zM21 14a2 2 0 0 0-2-2h-2v9h2a2 2 0 0 0 2-2z",
  mic: "M9 5a3 3 0 1 1 6 0v7a3 3 0 1 1-6 0ZM5 11a7 7 0 0 0 14 0M12 18v4M9 22h6",
  mail: "M4 4.5h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2Zm-2 2 10 7 10-7",
  pages: "M7 2h9l5 5v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm8 0v6h6M9 12h8M9 16h6",
  plus: "M12 4v16M4 12h16",
  translate: "M3 5h12M9 3v2m3 0c-1 5-4 9-9 12m2-9c1 3 4 6 7 7m0 6 5-12 5 12m-8-4h6",
  pairs: "M2 4h5v5H2zM17 15h5v5h-5zM2 15h5v5H2zM17 4h5v5h-5zM7 6h2c6 0 0 12 6 12h2M7 18h2m6-12h2",
  tiles: "M2 5h8v5H2zM14 5h8v5h-8zM5 14h14v5H5z",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  back: "M20 12H4m7-7-7 7 7 7",
  up: "M5 19 19 5M6 5h13v13",
  down: "m6 9 6 6 6-6",
  chevron: "m9 6 6 6-6 6",
  menu: "M3 6h18M3 12h18M3 18h18",
  close: "m6 6 12 12M6 18 18 6",
  check: "m4 12 5 5L20 6",
  circle: "M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9Zm-13 0 3 3 5-6",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  pencil: "m14 5 5 5M4 20l5-1L21 7q1-1-1-3t-3-1L5 15l-1 5ZM13 21h8",
  chart: "M3 20h18M5 16v-3m6 3V9m6 7V6M3 9l6-5 4 1 7-4",
  bars: "M4 20v-5h3v5H4Zm7 0V9h3v11h-3Zm7 0V4h3v16h-3Z",
  list: "M9 5h12M9 12h12M9 19h12M2 5l1 1 2-2m-3 8 1 1 2-2m-3 8 1 1 2-2",
  paper:
    "M9 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3M9 2h6v4H9ZM8 11h8m-8 4h5",
  clock: "M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9ZM12 7v5l3 2",
  user: "M20 21a8 7 0 0 0-16 0M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z",
  calendar:
    "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18",
  lock: "M6 10h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM8 10V6a4 4 0 1 1 8 0v4m-4 5v2",
  flag: "M5 22V4c6-5 8 4 15-1v11c-7 5-9-4-15 1",
  bookmark: "M6 3h12v18l-6-4-6 4V3Z",
  cap: "M2 9 12 4l10 5-10 5L2 9Zm4 2v6q6 4 12 0v-6m4-2v7",
  building: "M2 8 12 3l10 5H2Zm3 3v6m5-6v6m4-6v6m5-6v6M3 20h18",
  target: "M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 9-9m-4 0v4h4",
  home: "M3 10 12 3l9 7v11h-6v-7H9v7H3z",
  exit: "M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5",
  star: "m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z",
  card: "M3 5h18v14H3zM3 10h18m-14 5h4",
  layers: "m2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5",
  repeat: "M4 10a8 8 0 1 1 0 5M4 4v6h6",
  search: "M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Zm-2 6 6 6",
  bulb: "M9 21h6M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9H9Z",
};
export default function Icon({ name, size = 20, className = "", filled = false }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      data-icon={name === "arrow" ? "arrow" : undefined}
    >
      <path d={paths[name]} />
    </svg>
  );
}
