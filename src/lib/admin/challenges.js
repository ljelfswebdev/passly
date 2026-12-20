import {
  proofLabels,
  taskLabels,
  challengeLabels,
  scenarioLabels,
  examLevels,
} from "../learning/challenge-fields.js";
import { ensure } from "./structure.js";

function validateText(input, fields, path) {
  ensure(input && typeof input === "object" && !Array.isArray(input), path);
  return Object.fromEntries(
    Object.keys(fields).map((key) => {
      const text = input[key];
      const limit = ["passage", "model", "writingModel"].includes(key) ? 2400 : 500;
      ensure(
        typeof text === "string" && text.trim() && text.length <= limit && !/[<>\u0000]/.test(text),
        path + "." + key,
      );
      return [key, text.trim()];
    }),
  );
}
export function validateChallenges(input) {
  const labels = validateText(input?.labels, challengeLabels, "challenges.labels");
  const levels = {};
  for (const route of Object.keys(examLevels)) {
    const rows = input?.levels?.[route];
    const path = "challenges." + route;
    ensure(Array.isArray(rows) && rows.length >= 2 && rows.length <= 52, path);
    const titles = new Set();
    levels[route] = rows.map((row, i) => {
      const key = path + "." + (i + 1);
      const entry = validateText(row, scenarioLabels, key);
      for (const field of Object.keys(taskLabels)) {
        if (row[field] !== undefined && row[field] !== "")
          Object.assign(entry, validateText(row, { [field]: taskLabels[field] }, key));
      }
      if (examLevels[route] === "C1") {
        const { proof } = validateText(row, proofLabels, key);
        const quotes = proof.split("|");
        ensure(
          quotes.length === 3 &&
            new Set(quotes).size === 3 &&
            quotes.every((text) => text.trim() && entry.passage.includes(text)),
          key + ".proof",
        );
        const speakers = entry.passage.split("\n").filter((line) => /^[ABCD] • /.test(line));
        if (speakers.length) {
          ensure(
            speakers.length === 4 &&
              speakers.some(
                (line) => line.startsWith(entry.answer + " • ") && line.includes(quotes[0]),
              ),
            key + ".proof",
          );
        }
        entry.proof = proof;
      }
      const options = entry.choices.split("|").map((v) => v.trim());
      ensure(
        options.length === 3 &&
          options.every((v) => v && v.length <= 180) &&
          new Set(options.map((v) => v.toLowerCase())).size === 3 &&
          options.includes(entry.answer),
        key + ".choices",
      );
      ensure(
        entry.gap.split("___").length === 2 &&
          entry.accepted.split("|").every((a) => a.trim() && a.length <= 120),
        key + ".gap",
      );
      if (examLevels[route] === "B2") {
        const keyword = entry.gap.match(/\b([A-Z]{2,}) •/)?.[1].toLowerCase();
        if (keyword)
          ensure(
            entry.accepted.split("|").every((value) => {
              const words = value
                .trim()
                .toLowerCase()
                .replace(/n['’]t\b/g, " not")
                .replace(/['’](?:d|ll|s|ve|m|re)\b/g, " auxiliary")
                .split(/\s+/);
              return words.length >= 2 && words.length <= 5 && words.includes(keyword);
            }),
            key + ".accepted",
          );
      }
      ensure(!titles.has(entry.title), key + ".title");
      titles.add(entry.title);
      return entry;
    });
  }
  return { levels, labels };
}
