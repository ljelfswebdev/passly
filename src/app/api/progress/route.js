import { endpoint, json } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { accountClasses } from "@/lib/classroom/personal";
import { history } from "@/lib/learning/attempts";
import { store } from "@/lib/db";
export const GET = endpoint(
  async ({ user, request }) => {
    const { name, _id, email, route, bookmarks, examDate } = requireUser(user);
    if (new URL(request.url).searchParams.has("export")) {
      const all = await store().list("attempts", { owner: _id }, "started", 0, { questions: 0 });
      const classes = await accountClasses(_id);
      const reports = await store().list("reports", { owner: _id }, "created", 0, { owner: 0 });
      const { created, goal, zone, preference, acceptance } = user;
      return json(
        {
          name,
          email,
          route,
          bookmarks,
          words: user.words || [],
          teacherLanguage: user.teacherLanguage,
          studyMinutes: user.studyMinutes || 15,
          studySkill: user.studySkill || "",
          examDate,
          created,
          goal,
          zone,
          preference,
          acceptance,
          classes,
          reports,
          attempts: all,
        },
        200,
        {
          "Content-Disposition": 'attachment; filename="passly.json"',
        },
      );
    }
    return (await history(_id)).map(
      ({ _id, title, started, score, submitted, stage, route, mode }) => ({
        id: _id,
        title,
        started,
        score,
        submitted,
        stage,
        route,
        mode,
      }),
    );
  },
  { group: "progress" },
);
