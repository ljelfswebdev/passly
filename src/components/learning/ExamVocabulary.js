import { revision } from "@/lib/admin/catalogue";
import { permitted } from "@/lib/billing/access";
import { CollectWords } from "./Vocabulary";

// Match curated terms only on a completed, accessible result. Student responses
// and free-text notes never become public learning material.
export default async function ExamVocabulary({ attempt, papers, user, copy }) {
  const sources = papers.filter(
    (p) => p.training === "vocabulary" && p.routes[0] === attempt.route && permitted(p, user),
  );
  const text = attempt.questions
    .flatMap((q) => [q.passage, q.transcript, q.prompt, q.feedback.en])
    .filter(Boolean)
    .join("\n")
    .toLowerCase();
  const matches = await Promise.all(
    sources.map(async (source) => {
      const { questions } = await revision(source.hash);
      return questions
        .filter((q) => {
          const term = q.card.term.toLowerCase();
          const offset = text.indexOf(term);
          return (
            offset >= 0 &&
            !/[a-z]/.test(text.charAt(offset - 1) + text.charAt(offset + term.length))
          );
        })
        .map((q) => ({ id: q.id, source: source.id, term: q.card.term, gloss: q.card.gloss }));
    }),
  );
  const cards = matches
    .flat()
    .sort((a, b) => b.term.length - a.term.length)
    .slice(0, 10);
  if (!cards.length) return null;
  return <CollectWords cards={cards} copy={copy} saved={user.words || []} />;
}
