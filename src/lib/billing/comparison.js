import { isJunior } from "../learning/juniors.js";
import { mockExams } from "../learning/mocks.js";

export function planComparison({ lessons, papers, profiles }, plan) {
  const inCatalogue = (route) => isJunior(route) === (plan === "juniors");
  const included = (item) => item.routes.length > 0 && item.routes.every(inCatalogue);
  const topics = lessons.filter(included);
  const practice = papers.filter(included);
  const exams = mockExams(
    profiles.filter((profile) => inCatalogue(profile.id)),
    practice,
  );
  const free = (item) => item.access === "free";
  const questions = (rows) => rows.reduce((sum, item) => sum + item.count, 0);

  return {
    lessons: [topics.filter(free).length, topics.length],
    questions: [questions(topics.filter(free)), questions(topics)],
    papers: [practice.filter(free).length, practice.length],
    exams: [exams.filter((exam) => exam.parts.every(free)).length, exams.length],
  };
}
