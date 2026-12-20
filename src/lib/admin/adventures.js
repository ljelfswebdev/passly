import {
  adventureLabels,
  chapterLabels,
  turnLabels,
  weeklyLabels,
  weeklyTeacherLabels,
  caseLabels,
  finaleLabels,
} from "../learning/adventures.js";
import { juniorRoutes, dinosaurParts, palette } from "../learning/juniors.js";
import { ensure } from "./structure.js";
import { wordCount } from "../learning/exercises.js";

function fields(row, labels, path, optional = []) {
  ensure(row && typeof row === "object" && !Array.isArray(row), path);
  return Object.fromEntries(
    Object.keys(labels).map((name) => {
      const text = row[name] ?? "";
      ensure(
        typeof text === "string" &&
          (text.trim() || optional.includes(name)) &&
          text.length <= 450 &&
          !/[<>\u0000]/.test(text),
        path + "." + name,
      );
      return [name, text.trim()];
    }),
  );
}

function validateTurn(raw, path, scene, scenes) {
  const t = fields(raw, turnLabels, path, ["visual", "choices", "minimum", "passage", "sequence"]);
  if (!t.passage) delete t.passage;
  if (t.sequence) {
    const frames = t.sequence.split(/\s+/);
    ensure(
      ["say", "write"].includes(t.kind) &&
        frames.length === 3 &&
        new Set(frames).size === frames.length &&
        frames.every((n) => scenes.has(n)),
      path + ".sequence",
    );
  } else {
    delete t.sequence;
  }
  if (t.minimum) {
    ensure(
      t.kind === "write" &&
        /^[1-9]\d{0,2}$/.test(t.minimum) &&
        wordCount(t.answer) >= Number(t.minimum),
      path + ".minimum",
    );
  } else {
    delete t.minimum;
  }
  ensure(
    ["pick", "spot", "paint", "compare", "order", "spell", "word", "say", "write"].includes(t.kind),
    path + ".kind",
  );
  const options = t.choices.split("|").map((s) => s.trim());
  if (["pick", "spot", "paint", "compare"].includes(t.kind)) {
    ensure(
      options.length >= 2 &&
        options.length <= 8 &&
        options.every(Boolean) &&
        new Set(options).size === options.length &&
        options.includes(t.answer),
      path + ".choices",
    );
    if (t.kind === "spot") {
      const pins = t.visual.split(/\s+/);
      ensure(scene && pins.length === options.length && pins.length <= 4, path + ".visual");
      const points = pins.map((p) => p.split(",").map(Number));
      for (const [i, point] of points.entries()) {
        const [x, y] = point;
        ensure(
          /^\d{2},\d{2}$/.test(pins[i]) &&
            x >= 10 &&
            x <= 90 &&
            y >= 15 &&
            y <= 85 &&
            points
              .slice(0, i)
              .every(([px, py]) => Math.abs(px - x) >= 20 || Math.abs(py - y) >= 30),
          path + ".visual",
        );
      }
    }
    if (t.kind === "paint") {
      ensure(
        dinosaurParts.includes(t.visual) && options.every((o) => Object.hasOwn(palette, o)),
        path + ".visual",
      );
    }
    if (t.kind === "compare") {
      const rows = t.visual.split("/").map((row) => row.trim().split(/\s+/));
      ensure(
        rows.length === 2 &&
          rows.every((row) => row.length === options.length) &&
          options.every(
            (o, i) => o === String(i + 1) && (rows[0][i] !== rows[1][i]) === (o === t.answer),
          ),
        path + ".visual",
      );
    }
  } else {
    ensure(!t.choices, path + ".choices");
    if (t.kind === "spell") ensure(/^[a-z]{3,10}$/.test(t.answer), path + ".answer");
    if (t.kind === "word")
      ensure(
        t.answer.split("|").every((a) => /^[a-zA-Z'-]{1,32}$/.test(a)),
        path + ".answer",
      );
    if (t.kind === "order")
      ensure(
        t.answer.split(/\s+/).length >= 2 && t.answer.split(/\s+/).length <= 12,
        path + ".answer",
      );
  }
  return t;
}

// An icon or a punctuation change alone does not make a different solution.
function puzzleKey(text) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function validateWeekly(weekly, levels) {
  const labels = fields(weekly?.labels, weeklyLabels, "weekly.labels");
  const cases = {};
  for (const route of juniorRoutes) {
    const list = weekly?.cases?.[route];
    const path = "weekly." + route;
    ensure(Array.isArray(list) && list.length >= 2 && list.length <= 52, path);
    const titles = new Set();
    cases[route] = list.map((entry, index) => {
      const key = path + "." + (index + 1);
      const item = fields(entry, caseLabels, key);
      const answers = new Set();
      const prompts = new Set();
      const clues = new Set();
      function checkPuzzle(puzzle, path) {
        const options = puzzle.choices.split("|").map((v) => v.trim());
        ensure(
          options.length === 3 &&
            options.every((v) => v && v.length <= 80) &&
            new Set(options.map(puzzleKey)).size === 3 &&
            options.includes(puzzle.answer),
          path + ".choices",
        );
        const answer = puzzleKey(puzzle.answer);
        ensure(answer && !answers.has(answer), path + ".answer");
        answers.add(answer);
        const prompt = puzzleKey(puzzle.prompt);
        ensure(prompt && !prompts.has(prompt), path + ".prompt");
        prompts.add(prompt);
        for (const field of ["first", "second", "third"]) {
          const clue = puzzleKey(puzzle[field]);
          ensure(clue && !clues.has(clue) && !/[\r\n]/.test(puzzle[field]), path + "." + field);
          clues.add(clue);
        }
      }
      checkPuzzle(item, key);
      if (entry.alternatives !== undefined) {
        const path = key + ".alternatives";
        ensure(
          Array.isArray(entry.alternatives) &&
            entry.alternatives.length > 0 &&
            entry.alternatives.length <= 12,
          path,
        );
        item.alternatives = entry.alternatives.map((row, i) => {
          const name = path + "." + (i + 1);
          const puzzle = fields(row, finaleLabels, name);
          checkPuzzle(puzzle, name);
          return puzzle;
        });
      }
      ensure(!titles.has(item.title), key + ".title");
      titles.add(item.title);
      return item;
    });
  }
  const result = { labels, cases };
  if (weekly.teacher !== undefined) {
    result.teacher = fields(weekly.teacher, weeklyTeacherLabels, "weekly.teacher");
  }
  if (weekly.practice === undefined) return result;
  const practice = {};
  for (const route of juniorRoutes) {
    const rows = weekly.practice?.[route];
    const path = "weekly.practice." + route;
    ensure(Array.isArray(rows) && rows.length <= 60, path);
    const targets = new Set(levels[route].flatMap((chapter) => chapter.turns.map((t) => t.target)));
    practice[route] = rows.map((row, i) => {
      const key = path + "." + (i + 1);
      const turn = validateTurn(row, key, undefined, new Set());
      ensure(!["say", "write"].includes(turn.kind) && targets.has(turn.target), key + ".target");
      return turn;
    });
  }
  return { ...result, practice };
}

export function validateAdventures(value) {
  const copy = fields(value?.copy, adventureLabels, "adventures.copy");
  ensure(copy.colourReview.includes("{word}"), "adventures.copy.colourReview");
  const levels = {};
  for (const route of juniorRoutes) {
    const chapters = value?.levels?.[route];
    ensure(Array.isArray(chapters) && chapters.length >= 3 && chapters.length <= 12, route);
    const scenes = new Set(chapters.map((chapter) => chapter?.scene?.trim?.()).filter(Boolean));
    levels[route] = chapters.map((chapter, index) => {
      const path = route + "." + (index + 1);
      const info = fields(chapter, chapterLabels, path, ["scene", "description"]);
      if (info.scene || info.description) {
        ensure(/^[1-9]$/.test(info.scene) && info.description, path + ".scene");
      } else {
        delete info.scene;
        delete info.description;
      }
      ensure(
        Array.isArray(chapter.turns) && chapter.turns.length >= 3 && chapter.turns.length <= 6,
        path,
      );
      const turns = chapter.turns.map((turn, i) =>
        validateTurn(turn, path + "." + (i + 1), info.scene, scenes),
      );
      ensure(
        turns.some((t) => !["say", "write"].includes(t.kind)),
        path,
      );
      return { ...info, turns };
    });
  }
  return {
    copy,
    levels,
    ...(value.weekly !== undefined && { weekly: validateWeekly(value.weekly, levels) }),
  };
}
