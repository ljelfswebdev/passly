import { teachingFormats } from "./planning.js";
import { formats } from "../learning/exercises.js";
import { stages } from "../learning/constants.js";
import { materialKeys, teacherKeys } from "./teacher-labels.js";

export function dictionary(text) {
  return Object.fromEntries(
    text.split("\n").map((line) => line.split("=").map((value) => value.trim())),
  );
}

function selectKeys(copy, keys, prefix = "") {
  return Object.fromEntries(keys.map((key) => [key, copy[prefix + key]]));
}

// Derive a teacher-only view. The public catalogue and stored class data
// are shared with learners and must retain their original language.
export function teacherSettings(settings, user) {
  const copy = settings.teacherEnglish;
  if (user?.teacherLanguage !== "en" || !copy) return settings;
  const stageNames = selectKeys(copy, Object.keys(stages), "stage_");
  const formatNames = selectKeys(copy, Object.keys(formats), "format_");
  const titles = dictionary(copy.titles);
  for (const [key, label] of Object.entries(stages)) titles[label] = stageNames[key];
  const translated = teachingFormats({ ...copy, formatNames });
  for (const [key, label] of Object.entries(teachingFormats(settings.classroom)))
    titles[label] = translated[key] || label;
  titles[settings.classroom.mixed] = copy.mixed;
  titles[settings.classroom.series] = copy.series;
  return {
    ...settings,
    classroom: {
      ...settings.classroom,
      ...selectKeys(copy, teacherKeys),
      lang: "en",
      sourceMixed: settings.classroom.mixed,
      sourceSeries: settings.classroom.series,
      stageNames,
      formatNames,
      titles,
    },
    studio: settings.studio && { ...settings.studio, ...selectKeys(copy, materialKeys, "studio_") },
  };
}

// Only system-generated exercise titles are translated, never names, notes
// or assignment titles entered by the teacher.
export function activityTitle(title, copy) {
  if (!copy?.titles || !title) return title;
  return title
    .split(" · ")
    .map((part) => {
      const suffix = part.match(/ \d+$/u)?.[0] || "";
      const name = part.slice(0, part.length - suffix.length);
      return Object.hasOwn(copy.titles, name) ? copy.titles[name] + suffix : part;
    })
    .join(" · ");
}
