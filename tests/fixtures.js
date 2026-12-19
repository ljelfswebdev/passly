// Generated, synthetic records for isolated tests. No page or application
// imports this module. Set POLITEST_TEST_SNAPSHOT to check a CMS export instead.
import { classroomLabels } from "../src/lib/classroom/labels.js";
import { readFileSync } from "node:fs";
import { menuEditorData } from "../src/lib/admin/structure.js";
import { describe } from "../src/lib/admin/catalogue.js";
import { stageList } from "../src/lib/learning/constants.js";
import { formats } from "../src/lib/learning/exercises.js";
const rows = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const pair = (tag) => ({ es: "ES " + tag, en: "EN " + tag });
const example = (id, i) => ({
  id: id + "-q" + String(i + 1).padStart(2, "0"),
  prompt: "Input " + id + " " + i + " ___",
  type: "single",
  options: ["has", "not-a", "not-b"].map((text, k) => ({ id: "key" + k, text })),
  answer: "key0",
  feedback: pair("feedback " + i),
});
const codes = ["cambridge-a2-key", "cambridge-b1-preliminary"];
function makeLesson(n) {
  const id = "g" + String(n).padStart(2, "0");
  const slug =
    { 1: "be-in-the-present", 4: "possessive-forms", 25: "present-perfect" }[n] || "test-" + id;
  const topic = {
    id,
    slug,
    module: "Fixture",
    title: { es: "ES " + n, en: slug.replaceAll("-", " ") },
    access: n <= 3 || (n >= 20 && n <= 40) ? "free" : "plus",
    routes: codes,
    objectives: { form: pair("A"), rule: pair("B") },
    blocks: ["use", "form", "contrast", "examples", "mistakes", "worked", "takeaway"].map(
      (kind) => ({ kind, heading: pair(kind), rows: [pair(kind)] }),
    ),
    summary: "Summary " + id,
  };
  const questions = rows(40, (i) => ({
    ...example(id, i),
    stage: stageList[Math.floor(i / 10)],
    objective: i % 2 ? "form" : "rule",
  }));
  const sets = rows(7, (i) => ({
    id: id + "-set" + i,
    stage: questions[i * 5].stage,
    questionIds: questions.slice(i * 5, i === 6 ? 40 : i * 5 + 5).map((q) => q.id),
  }));
  const patterns = rows(10, (i) => {
    const text = (v) => [
      "ES " + id + " " + i + " " + v + " @.",
      "EN " + id + " " + i + " " + v + " ___ @.",
    ];
    return {
      objective: "form",
      es: text(0)[0],
      frame: text(0)[1],
      variants: rows(15, (j) => text(j + 1)),
      lead: "Start " + i,
      forms: ["a", "b", "c"],
      terms: rows(10, (j) => ["x" + j, "y" + j]),
    };
  });
  return { schemaVersion: 1, kind: "lesson", topic, questions, sets, patterns };
}
export function synthetic() {
  const profiles = codes.map((id, i) => ({
    kind: "route",
    id,
    schemaVersion: 1,
    title: "Route " + i,
    short: "R" + i,
    description: "Sample",
    condition: "Condition",
    url: "https://example.test/",
    parts: [["Part", "0", "Sample"]],
  }));
  const papers = rows(20, (i) => {
    const id =
      ["cambridge-lectura-01", "cambridge-opiniones", "cambridge-oral-01"][i] || "test-mock-" + i;
    const questions = rows(i === 0 ? 32 : 10, (j) => {
      if (i === 0 && j >= 30)
        return {
          id: id + "-open" + j,
          type: "writing",
          prompt: "O" + j,
          group: "A",
          feedback: pair("test"),
          model: "Sample",
          checklist: ["Review"],
        };
      return { ...example(id, j), group: "A" };
    });
    return {
      kind: "paper",
      schemaVersion: 1,
      id,
      slug: id,
      title: id,
      questions,
      route: codes[i % 2],
      component: 0,
      minutes: 45,
      description: id,
      access: i === 0 || (i >= 3 && i <= 7) ? "free" : "plus",
    };
  });
  const items = {};
  const revisions = [...profiles, ...papers, ...rows(60, (i) => makeLesson(i + 1))].map((pack) => {
    const info = describe(pack);
    items[info.id] = { draft: info, live: info, status: "published" };
    return { _id: info.hash, key: info.id, pack };
  });
  const posts = rows(9, (i) => ({
    _id:
      ["plan-ingles-a2-cuatro-semanas", "listening-cambridge-numeros-horas"][i] || "test-post-" + i,
    title: i === 1 ? "Números" : "Test " + i,
    category: i === 1 ? "examen" : "estudio",
    exam: i === 1 ? "cambridge" : "general",
    art: "timer",
    excerpt: "Test excerpt",
    body: "Test ".repeat(280),
    state: "release",
    releaseAt: 1700000000000 - i,
    updated: 1700000000000 - i,
    created: 1700000000000 - i,
    author: "Test author",
    v: 1,
  }));
  const diagnostic = rows(10, (i) => ({
    ...example("diag", i),
    topicId: "g25",
    objective: "form",
  }));
  const banner = {
    heading: "Test heading",
    intro: "Test intro",
    eyebrow: "Test",
    highlight: "",
    ending: "",
    cover: null,
    position: "auto",
    mobilePosition: "auto",
    primary: "Test action",
    primaryLink: "/diagnostico",
    secondary: "",
    secondaryLink: "/gramatica",
    benefits: "",
  };
  const line = { title: "Test title", label: "Test label", intro: "Test intro" };
  const sample = Object.keys(formats).map((type, i) => ({ ...example("demo", i), type }));
  Object.assign(sample[1], { left: ["L"], right: ["R"], pairs: [{ es: "L", en: "R" }] });
  Object.assign(sample[2], { tiles: ["A", "B"], slots: 2, accepted: ["A B"] });
  Object.assign(sample[3], { replacements: ["A", "B"], accepted: ["A"] });
  Object.assign(sample[4], { turns: ["X", "Y"], tiles: ["Y", "X"], slots: 2 });
  Object.assign(sample[5], {
    labels: ["A", "B"],
    cards: ["X", "Y"],
    groups: [
      { label: "A", items: ["X"] },
      { label: "B", items: ["Y"] },
    ],
  });
  const nav = Object.fromEntries(
    ["gramatica", "practicar", "simulacros", "precios", "blog", "requisitos"].map((key) => [
      key,
      key,
    ]),
  );
  const fields = {
    account: Object.fromEntries(
      ["login", "register", "forgot", "reset", "verify"].map((k) => [
        k,
        { title: k, intro: "Test", button: k },
      ]),
    ),
    contact: { ...line, helpTitle: "Help", helpText: "Test", helpButton: "Open" },
    cookieBanner: {
      title: "Cookies",
      copy: "Sample",
      accept: "Yes",
      reject: "No",
      policy: "Policy",
      manage: "Choices",
    },
    forms: {
      contact: "sample",
      items: [
        {
          id: "sample",
          name: "Test form",
          active: true,
          button: "Post",
          notice: "Test notice",
          successTitle: "Test success",
          successText: "Thanks",
          fields: ["text", "email", "textarea", "consent"].map((type, i) => ({
            type,
            id: "t" + i,
            label: "Field " + i,
            required: true,
            placeholder: "",
            options: [],
          })),
        },
      ],
    },
    guest: { ...banner, resume: "Resume" },
    member: { ...banner, heading: "{nombre}", primaryLink: "{siguiente}" },
    homepage: {
      showFaq: true,
      faqTitle: "FAQ",
      faqLabel: "Test",
      helpCentre: "Test",
      features: [{ title: "Grammar" }, { title: "Practice" }],
      showFeatures: false,
    },
    general: {
      title: "Sample",
      description: "Demo",
      nav,
      footerLinks: { ayuda: "Test" },
      footer: "Test",
    },
    faq: [["Q", "A"]],
    pricing: {
      ...line,
      plusTitle: "Plus",
      termLabel: "Billing period",
      monthlyTerm: "One month",
      quarterlyTerm: "Three months",
      annualTerm: "One year",
      bestValue: "Best value",
      savingsLabel: "Save {amount} ({percent})",
      equivalentLabel: "{amount}/month",
      savingsBasis: "Compared with monthly payments.",
      lessonCount: "{n} topics",
      questionCount: "{n} questions",
      paperCount: "{n} papers",
      openHeading: "Open",
      openTitle: "Free",
      openIntro: "Intro",
      openDetails: "Details",
      comingSoon: "Soon",
      discountLabel: "Code",
      discountApplied: "Applied",
      applyCode: "Apply",
      checkoutButton: "Checkout",
    },
    listings: {
      listening: { ...line, tracks: "Test" },
      grammar: line,
      practice: line,
      blog: line,
      mocks: {
        ...line,
        skillLabel: "Skill",
        skillAll: "All",
        skillReading: "Read",
        skillWriting: "Write",
        skillListening: "Listen",
        skillSpeaking: "Speak",
        skillUse: "Usage",
      },
    },
    requirements: { ...line, source: "https://example.test/" },
    diagnosticPage: { ...line, benefits: ["Test"] },
    guide: { ...line, rules: ["Test"] },
    demos: sample,
    instructions: {
      ...formats,
      listenTwice: "Test {n}",
      replay: "Replay",
      transcript: "Transcript",
      afterReview: "Test",
      audioError: "Test",
    },
    dialogue: { answers: rows(10, (i) => "A" + i), responses: rows(10, (i) => "B" + i) },
  };
  for (const page of ["privacidad", "aviso-legal", "cookies", "condiciones", "ayuda"])
    fields[page] = { title: page, sections: [["Test", "Sample"]] };
  Object.assign(fields.account.register, {
    termsLink: "Read terms",
    eligibility: "Student declaration",
    teacherEligibility: "Teacher declaration",
    agreement: "Accept terms",
    privacyLink: "Privacy notice",
    transfer: "Optional import",
  });
  fields.classroom = Object.fromEntries(
    Object.keys(classroomLabels).map((key) => [key, "Class " + key]),
  );
  fields.menus = menuEditorData(fields);
  delete fields.general.nav;
  delete fields.general.footerLinks;
  return { format: "politest-1", items, revisions, posts, media: [], diagnostic, fields };
}
let cache;
export function testData() {
  return (cache ??= process.env.POLITEST_TEST_SNAPSHOT
    ? JSON.parse(readFileSync(process.env.POLITEST_TEST_SNAPSHOT, "utf8"))
    : synthetic());
}
