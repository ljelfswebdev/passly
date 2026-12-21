import { juniorLabels, libraryLabels } from "../learning/junior-labels.js";
import { teacherEnglishLabels } from "../classroom/teacher-labels.js";
import { coachLabels } from "../learning/coach-labels.js";
import { studioLabels } from "../learning/studio-labels.js";
import {
  classroomLabels,
  securityLabels,
  selectionLabels,
  planningLabels,
} from "../classroom/labels.js";
import { RequestError } from "../request-error.js";
import { safeNext } from "../learning/constants.js";

export function searchCopy(input) {
  const labels = record(input, "lessonLabel exerciseLabel relatedGuides", "general.search", 80);
  const levels = ["a2", "b1", "b2", "c1"];
  return {
    ...labels,
    ...Object.fromEntries(
      levels.map((level) => [
        level,
        {
          title: plain(input[level]?.title, "general.search." + level + ".title", 72),
          description: plain(
            input[level]?.description,
            "general.search." + level + ".description",
            170,
          ),
        },
      ]),
    ),
  };
}
export function validateListeningControls(listening) {
  if (
    !listening ||
    (!Object.hasOwn(listening, "showMore") && !Object.hasOwn(listening, "showLess"))
  )
    return;
  return record(listening, "showMore showLess", "listings.listening", 48);
}

export const skillFields = [
  "skillLabel",
  "skillAll",
  "skillReading",
  "skillWriting",
  "skillListening",
  "skillSpeaking",
  "skillUse",
];

export function validateSkills(mocks) {
  if (!mocks || !skillFields.some((key) => Object.hasOwn(mocks, key))) return;
  for (const key of skillFields) plain(mocks[key], "listings.mocks." + key, 50);
}

export const pricingFields = [
  "comingSoon",
  "openIntro",
  "openDetails",
  "openTitle",
  "openHeading",
  "discountLabel",
  "discountApplied",
  "applyCode",
  "checkoutButton",
];

export const termFields = ["termLabel", "monthlyTerm", "quarterlyTerm", "annualTerm"];

export const savingsFields = ["savingsLabel", "equivalentLabel", "savingsBasis"];

export function validatePricing(pricing) {
  ensure(pricing && typeof pricing === "object" && !Array.isArray(pricing), "pricing");
  if (termFields.some((key) => Object.hasOwn(pricing, key))) {
    for (const key of termFields) plain(pricing[key], "pricing." + key, 50);
  }
  if (Object.hasOwn(pricing, "bestValue")) plain(pricing.bestValue, "pricing.bestValue", 32);
  if (savingsFields.some((key) => Object.hasOwn(pricing, key))) {
    for (const key of savingsFields) plain(pricing[key], "pricing." + key, 100);
    for (const key of ["savingsLabel", "equivalentLabel"]) {
      const tokens = pricing[key].match(/\{[^}]*\}/g) || [];
      const expected = key === "savingsLabel" ? ["{amount}", "{percent}"] : ["{amount}"];
      ensure(tokens.sort().join() === expected.join(), "pricing." + key);
    }
  }
  if (!pricingFields.some((key) => Object.hasOwn(pricing, key))) return;
  for (const key of pricingFields) plain(pricing[key], "pricing." + key, 350);
}

export function ensure(ok, path) {
  if (!ok) throw new RequestError("Revisa este campo · " + path, 422);
}
function plain(value, path, max = 200, required = true) {
  ensure(
    typeof value === "string" &&
      (!required || value.trim()) &&
      value.length <= max &&
      !/[<>\u0000]/.test(value),
    path,
  );
  return value.trim();
}
function record(obj, keys, path, max = 1500) {
  ensure(obj && typeof obj === "object" && !Array.isArray(obj), path);
  return Object.fromEntries(
    keys.split(" ").map((key) => [key, plain(obj[key], path + "." + key, max)]),
  );
}
function list(value, path, max = 30) {
  ensure(Array.isArray(value) && value.length > 0 && value.length <= max, path);
  return value;
}
function idOf(v, path) {
  ensure(
    typeof v === "string" &&
      /^[a-z][a-z0-9-]{0,62}$/.test(v) &&
      !["constructor", "prototype"].includes(v),
    path,
  );
  return v;
}
function unique(rows, path) {
  ensure(new Set(rows.map((v) => v.toLowerCase())).size === rows.length, path);
}
function menuLink(link) {
  if (safeNext(link, "")) return true;
  try {
    const url = new URL(link);
    return /^https:\/\//i.test(link) && !url.username && !url.password && !/[\s\\]/.test(link);
  } catch {
    return false;
  }
}
export function validateMenus(input) {
  const items = list(input?.items, "menus", 20).map((m, i) => {
    const path = "menus." + (i + 1);
    const id = idOf(m?.id, path);
    const name = plain(m.name, path + ".name", 60);
    const links = list(m.links, path + ".links", 30).map((l, j) => {
      const row = path + "." + (j + 1);
      const label = plain(l?.label, row + ".label", 65);
      const link = plain(l.link, row + ".link", 500);
      ensure(menuLink(link), row + ".link");
      if (l.submenu !== undefined)
        return { label, link, submenu: idOf(l.submenu, row + ".submenu") };
      return { label, link };
    });
    return { id, name, links };
  });
  unique(
    items.map((m) => m.id),
    "menus.id",
  );
  unique(
    items.map((m) => m.name),
    "menus.name",
  );
  const locations = {};
  for (const area of ["header", "mobile", "footer"]) {
    const id = input.locations?.[area];
    ensure(
      items.some((m) => m.id === id),
      "menus." + area,
    );
    locations[area] = id;
  }
  for (const parent of items) {
    for (const row of parent.links) {
      if (!row.submenu) continue;
      const child = items.find((item) => item.id === row.submenu);
      ensure(
        child && !child.links.some((link) => link.submenu) && parent.id !== locations.footer,
        "menus.submenu",
      );
    }
  }
  const controls =
    input.backLabel === undefined && input.allLabel === undefined
      ? {}
      : record(input, "backLabel allLabel", "menus", 40);
  return { locations, items, ...controls };
}
export function validInbox(value) {
  return (
    typeof value === "string" &&
    value.length <= 254 &&
    /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value)
  );
}
export function validateForms(input) {
  const items = list(input?.items, "forms", 20).map((f, i) => {
    const path = "forms." + (i + 1);
    const id = idOf(f?.id, path);
    const meta = record(f, "name button successTitle successText notice", path);
    const fields = list(f.fields, path + ".fields", 30).map((field, j) => {
      const key = path + ".fields." + (j + 1);
      const id = idOf(field?.id, key);
      const { type, required } = field;
      ensure(
        ["text", "email", "textarea", "select", "checkbox", "radio", "consent"].includes(type),
        key + ".type",
      );
      ensure(typeof required === "boolean" && (type !== "consent" || required), key + ".required");
      const label = plain(field.label, key + ".label", 350);
      const placeholder = plain(field.placeholder ?? "", key + ".placeholder", 160, false);
      const options = ["select", "radio"].includes(type)
        ? list(field.options, key + ".options", 40).map((s) => plain(s, key + ".options", 120))
        : [];
      if (options.length) {
        ensure(options.length >= 2, key + ".options");
        unique(options, key + ".options");
      }
      return { id, type, required, label, placeholder, options };
    });
    unique(
      fields.map((v) => v.id),
      path + ".id",
    );
    if (id === "derechos") {
      ensure(
        f.active &&
          input.contact !== id &&
          fields.length === 2 &&
          fields.every((field) => field.required) &&
          fields.some((field) => field.type === "email") &&
          fields.some((field) => field.type === "textarea"),
        path + ".derechos",
      );
    } else {
      ensure(
        fields.filter((v) => v.type === "consent").length === 1 && fields.length > 1,
        path + ".consent",
      );
    }
    ensure(typeof f.active === "boolean", path + ".active");
    return { id, ...meta, active: f.active, fields };
  });
  unique(
    items.map((f) => f.id),
    "forms.id",
  );
  unique(
    items.map((f) => f.name),
    "forms.name",
  );
  ensure(
    items.some((f) => f.active && f.id === input.contact),
    "forms.contact",
  );
  return { contact: input.contact, items };
}
export function validateRecipients(items) {
  return Object.fromEntries(
    items.map((f) => {
      const email = f.recipient?.trim?.() || "";
      ensure(validInbox(email), "forms." + f.name + ".email");
      return [f.id, email];
    }),
  );
}
export function validateTeacherEnglish(input) {
  ensure(input && typeof input === "object" && !Array.isArray(input), "teacherEnglish");
  const result = {};
  const hasPlanning = Object.keys(planningLabels).some((key) => Object.hasOwn(input, key));
  for (const name of Object.keys(teacherEnglishLabels)) {
    if (!hasPlanning && Object.hasOwn(planningLabels, name)) continue;
    if (
      (name === "accountBack" || Object.hasOwn(securityLabels, name)) &&
      input[name] === undefined
    )
      continue;
    const path = "teacherEnglish." + name;
    const glossary = name === "messages" || name === "titles";
    const text = plain(input[name], path, glossary ? 12000 : 450);
    if (glossary) {
      const seen = new Set();
      for (const line of text.split("\n")) {
        const parts = line.split("=").map((v) => v.trim());
        ensure(parts.length === 2 && parts.every(Boolean) && !seen.has(parts[0]), path);
        seen.add(parts[0]);
      }
    }
    result[name] = text;
  }
  return result;
}
export function validateJuniors(input) {
  const expanded = Object.keys(libraryLabels).some((key) => Object.hasOwn(input || {}, key));
  const keys = Object.keys(juniorLabels).filter(
    (key) => expanded || !Object.hasOwn(libraryLabels, key),
  );
  return record(input, keys.join(" "), "juniors", 450);
}
export function validateStudio(input) {
  const controls = Object.keys(coachLabels).filter((key) => Object.hasOwn(input || {}, key));
  return record(input, [...Object.keys(studioLabels), ...controls].join(" "), "studio", 450);
}
export function validateClassroom(value) {
  const current = Object.keys(selectionLabels).some((key) => Object.hasOwn(value || {}, key));
  const hasPlanning = Object.keys(planningLabels).some((key) => Object.hasOwn(value || {}, key));
  const keys = Object.keys(classroomLabels).filter((key) =>
    Object.hasOwn(planningLabels, key)
      ? hasPlanning
      : key === "accountBack" || Object.hasOwn(securityLabels, key)
        ? value?.[key] !== undefined
        : current || !Object.hasOwn(selectionLabels, key),
  );
  return record(value, keys.join(" "), "classroom", 450);
}
export const structure = {
  forms: validateForms,
  menus: validateMenus,
  contact: (v) => record(v, "label title intro helpTitle helpText helpButton", "contact"),
  cookieBanner: (v) => record(v, "title copy accept reject manage policy", "cookieBanner", 450),
  account: (v) =>
    Object.fromEntries(
      ["login", "register", "forgot", "reset", "verify"].map((k) => [
        k,
        record(
          v?.[k],
          k === "register" && v?.register?.eligibility !== undefined
            ? "title intro button eligibility teacherEligibility agreement privacyLink transfer" +
                (v.register.termsLink !== undefined ? " termsLink" : "") +
                (v.register.testMailNotice !== undefined ? " testMailNotice" : "") +
                (v.register.testAccessNotice !== undefined ? " testAccessNotice" : "")
            : "title intro button",
          "account." + k,
          350,
        ),
      ]),
    ),
};
export function publicMenus(general, menus) {
  if (menus)
    return Object.fromEntries(
      Object.entries(menus.locations).map(([area, id]) => [
        area,
        menus.items
          .find((m) => m.id === id)
          .links.map((row) =>
            row.submenu
              ? { ...row, children: menus.items.find((m) => m.id === row.submenu).links }
              : row,
          ),
      ]),
    );
  // Legacy installations keep their existing menu labels until the first menu edit.
  const links = (labels) =>
    Object.entries(labels).map(([slug, label]) => ({ label, link: "/" + slug }));
  const mobile = links(general.nav);
  return {
    mobile,
    header: mobile.filter((l) => l.link !== "/requisitos"),
    footer: links(general.footerLinks),
  };
}
export function menuEditorData(fields) {
  if (fields.menus) return fields.menus;
  const menus = publicMenus(fields.general);
  return {
    locations: { header: "header", mobile: "mobile", footer: "footer" },
    items: Object.entries(menus).map(([id, links]) => ({ id, name: id, links })),
  };
}
