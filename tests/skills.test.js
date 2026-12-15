import assert from "node:assert/strict";
import test from "node:test";
import { paperSkills } from "../src/lib/learning/mocks.js";

test("skills follow the certificate and distinguish standalone and combined papers", () => {
  const a2 = { parts: [["Reading & Writing"], ["Listening"], ["Speaking"]] };
  const b1 = { parts: [["Reading"], ["Writing"], ["Listening"], ["Speaking"]] };
  const first = { parts: [["Reading & Use of English"], ["Writing"], ["Listening"], ["Speaking"]] };
  const paper = { component: 0, mock: "Mock 1" };
  assert.deepEqual(paperSkills(paper, a2), ["reading", "writing"]);
  assert.deepEqual(paperSkills({ component: 0, title: "Writing · A message" }, a2), ["writing"]);
  assert.deepEqual(paperSkills({ component: 0, title: "Reading · A text" }, a2), ["reading"]);
  assert.deepEqual(paperSkills({ component: 1 }, a2), ["listening"]);
  assert.deepEqual(paperSkills({ component: 1 }, b1), ["writing"]);
  assert.deepEqual(paperSkills({ component: 2 }, b1), ["listening"]);
  assert.deepEqual(paperSkills({ component: 2 }, a2), ["speaking"]);
  assert.deepEqual(paperSkills({ component: 3 }, first), ["speaking"]);
  assert.deepEqual(paperSkills(paper, first), ["reading", "use-of-english"]);
  assert.deepEqual(paperSkills({ component: 0, title: "Key word transformations" }, first), [
    "use-of-english",
  ]);
  assert.deepEqual(paperSkills({ component: 0, title: "Open cloze" }, b1), ["reading"]);
  assert.deepEqual(paperSkills({ hasAudio: true, title: "Dictado" }, a2), ["listening"]);
});
