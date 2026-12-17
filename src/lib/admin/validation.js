import {
  inGrid,
  isJunior,
  juniorLevels,
  juniorRoutes,
  dinosaurParts,
  palette,
} from "../learning/juniors.js";
import { programmeParts } from "../learning/programme.js";
import { sentence } from "../learning/practice-bank.js";
import { tilesFor } from "../learning/exercises.js";
import { RequestError } from "../request-error.js";
import { stages } from "../learning/constants.js";
import { blockTypes, questionTypes } from "./definitions.js";
import { normalized, openTask } from "../learning/assessment.js";
function ensure(ok, path, message = "Comprueba el valor de este campo.") {
  if (!ok) throw new RequestError(path + " · " + message, 422);
}
function shape(obj, keys, path) {
  ensure(obj && typeof obj === "object" && !Array.isArray(obj), path, "Se esperaba un objeto.");
  for (const k of Object.keys(obj))
    ensure(keys.split(" ").includes(k), path + "." + k, "Propiedad no admitida.");
}
function value(s, path, max = 1500) {
  ensure(
    typeof s === "string" && s.trim().length && s.length <= max && !/[<>]/u.test(s),
    path,
    "Introduce texto sin etiquetas.",
  );
}
function key(s, path) {
  ensure(
    typeof s === "string" &&
      /^[a-z][a-z0-9-]{0,85}$/.test(s) &&
      !["constructor", "prototype"].includes(s),
    path,
    "Usa letras minúsculas, números y guiones.",
  );
}
function list(items, path, max = 5000) {
  ensure(
    Array.isArray(items) && items.length > 0 && items.length <= max,
    path,
    "Revisa el número de elementos.",
  );
}
function unique(items, path) {
  ensure(
    new Set(items).size === items.length,
    path,
    "Hay duplicados. Revisa los identificadores y las preguntas.",
  );
}
function bilingual(obj, path) {
  shape(obj, "es en", path);
  value(obj.es, path + ".es");
  value(obj.en, path + ".en");
}
export function parsePack(raw) {
  ensure(typeof raw === "string" && Buffer.byteLength(raw) <= 6000000, "JSON", "Máximo 6 MB.");
  // Scan key tokens before JSON.parse can silently keep the last duplicate.
  const stack = [];
  try {
    for (const [token] of raw.matchAll(/"(?:[^"\\]|\\.)*"\s*:?|[{}\[\]]/gs)) {
      if (token === "{" || token === "[") stack.push(new Set());
      else if (token === "}" || token === "]") stack.pop();
      else if (token.endsWith(":")) {
        const name = JSON.parse(token.slice(0, -1));
        ensure(
          !["__proto__", "constructor", "prototype"].includes(name) && !stack.at(-1)?.has(name),
          name,
          "Clave repetida o no permitida.",
        );
        stack.at(-1).add(name);
      }
      ensure(stack.length <= 24, "JSON", "Demasiados niveles de anidación.");
    }
    return JSON.parse(raw);
  } catch (e) {
    if (e instanceof RequestError) throw e;
    throw new RequestError("El archivo JSON no es válido.");
  }
}
export function validateQuestion(q, path, topic, paper = false) {
  shape(
    q,
    "id stage objective prompt feedback play type options answer accepted caseSensitive ignorePunctuation pairs groups turns replacements decoys" +
      (paper
        ? " audio audioFrom transcript passage group image imageAlt imageId minimum model checklist anchor weight credit maxWords cue reasons card proof"
        : ""),
    path,
  );
  if (q.play !== undefined) {
    const play = q.play;
    shape(play, "kind help part grid", path + ".play");
    value(play.help, path + ".play.help", 450);
    ensure(
      ["voice", "picture", "paint", "hunt", "memory"].includes(play.kind),
      path + ".play.kind",
    );
    if (play.kind === "picture" || play.kind === "memory")
      ensure(q.type === "single", path + ".type");
    if (play.kind === "paint") {
      ensure(
        q.type === "single" &&
          dinosaurParts.includes(play.part) &&
          Array.isArray(q.options) &&
          q.options.every((o) => Object.hasOwn(palette, o?.text)),
        path + ".play.part",
      );
    } else ensure(play.part === undefined, path + ".play.part");
    if (play.kind === "hunt") {
      const grid = play.grid;
      list(grid, path + ".play.grid", 10);
      ensure(
        grid.length >= 3 &&
          grid.every(
            (row) => typeof row === "string" && /^[A-Z]+$/.test(row) && row.length === grid.length,
          ) &&
          q.type === "gap" &&
          Array.isArray(q.accepted) &&
          q.accepted.length === 1 &&
          /^[A-Z]{2,10}$/.test(q.accepted[0]) &&
          inGrid(grid, q.accepted[0]),
        path + ".play.grid",
      );
    } else ensure(play.grid === undefined, path + ".play.grid");
  }
  if (paper) {
    if (q.weight !== undefined) ensure(q.weight === 2 && !openTask(q), path + ".weight");
    if (q.maxWords !== undefined)
      ensure([5, 6].includes(q.maxWords) && q.credit !== undefined, path + ".maxWords");
    if (q.credit !== undefined) {
      list(q.credit, path + ".credit", 50);
      ensure(
        q.weight === 2 && q.type === "gap" && q.credit.length === q.accepted?.length,
        path + ".credit",
      );
      q.credit.forEach((row, i) => {
        value(row, path + ".credit", 250);
        const parts = row.split("|");
        ensure(
          parts.length === 2 &&
            parts.every((x) => x.trim()) &&
            normalized(parts.join(" "), q) === normalized(q.accepted[i], q),
          path + ".credit",
        );
      });
    }
    if (q.proof !== undefined) {
      value(q.proof, path + ".proof", 1200);
      ensure(q.passage?.includes(q.proof), path + ".proof");
    }
    if (q.reasons !== undefined) {
      list(q.reasons, path + ".reasons", 12);
      ensure(q.reasons.length === q.options?.length, path + ".reasons");
      q.reasons.forEach((r) => value(r, path + ".reasons", 600));
    }
    if (q.cue !== undefined) {
      shape(q.cue, "from to text", path + ".cue");
      const { from, to, text } = q.cue;
      ensure(
        Number.isFinite(from) && Number.isFinite(to) && from >= 0 && to > from && to <= 3600,
        path + ".cue",
      );
      value(text, path + ".cue.text", 6000);
      ensure(
        (
          q.transcript || topic.questions?.find((item) => item.id === q.audioFrom)?.transcript
        )?.includes(text),
        path + ".cue.text",
      );
    }
    if (q.card !== undefined) {
      shape(q.card, "term gloss example tip", path + ".card");
      for (const k of ["term", "gloss", "example", "tip"])
        value(q.card[k], path + ".card." + k, 450);
      ensure(q.card.example.includes(q.card.term), path + ".card");
    }
  }
  key(q.id, path + ".id");
  ensure(q.id.startsWith(topic.id + "-"), path + ".id", "Empieza con " + topic.id + "-.");
  value(q.prompt, path + ".prompt");
  bilingual(q.feedback, path + ".feedback");
  ensure(Object.hasOwn(questionTypes, q.type), path + ".type");
  if (!paper) {
    ensure(
      Object.hasOwn(stages, q.stage) &&
        Object.hasOwn(topic.objectives, q.objective) &&
        !openTask(q),
      path + ".objective",
      "Usa una etapa y un objetivo del tema.",
    );
  } else {
    value(q.group, path + ".group");
    if (q.audio !== undefined || q.transcript !== undefined) {
      value(q.transcript, path + ".transcript", 6000);
      ensure(
        typeof q.audio === "string" &&
          q.audio.length <= 1800000 &&
          q.audio.length % 4 === 0 &&
          /^[A-Za-z0-9+/]+={0,2}$/.test(q.audio),
        path + ".audio",
      );
      const bytes = Buffer.from(q.audio, "base64");
      ensure(
        bytes.length >= 128 &&
          (bytes.toString("ascii", 0, 3) === "ID3" ||
            (bytes[0] === 255 && (bytes[1] & 224) === 224)),
        path + ".audio",
        "Usa un archivo MP3.",
      );
    }
    if (q.passage !== undefined) value(q.passage, path + ".passage", 8000);
    if (q.imageId !== undefined) {
      ensure(typeof q.imageId === "string" && /^[0-9a-f-]{36}$/.test(q.imageId), path + ".imageId");
      ensure(
        typeof q.image === "string" &&
          /^https:\/\/res\.cloudinary\.com\/[a-zA-Z0-9_-]+\/image\/upload\/v\d+\/[a-z0-9_/-]+\.webp$/.test(
            q.image,
          ),
        path + ".image",
      );
      value(q.imageAlt, path + ".imageAlt", 500);
    } else if (typeof q.image === "string" && q.image.startsWith("data:image/webp;base64,")) {
      ensure(
        q.image.length < 500000 && /^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(q.image),
        path + ".image",
      );
      const bytes = Buffer.from(q.image.split(",")[1], "base64");
      ensure(
        bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP",
        path + ".image",
      );
      value(q.imageAlt, path + ".imageAlt", 500);
    } else {
      if (q.image !== undefined) ensure(q.image === "/historia.webp", path + ".image");
      if (q.imageAlt !== undefined) {
        ensure(!!q.image, path + ".image");
        value(q.imageAlt, path + ".imageAlt", 500);
      }
    }
    if (q.minimum !== undefined)
      ensure(Number.isInteger(q.minimum) && q.minimum > 0 && q.minimum <= 500, path + ".minimum");
    if (q.anchor) ensure(/^[-a-z0-9]+#[a-z]+$/.test(q.anchor), path + ".anchor");
  }
  for (const prop of ["caseSensitive", "ignorePunctuation"])
    if (q[prop] !== undefined) ensure(typeof q[prop] === "boolean", path + "." + prop);
  const extra = {
    pairs: ["pairs"],
    sort: ["groups"],
    dialogue: ["turns", "decoys"],
    arrange: ["decoys"],
    correction: ["replacements"],
  };
  for (const prop of Object.values(extra).flat())
    if (q[prop] !== undefined) ensure(extra[q.type]?.includes(prop), path + "." + prop);
  if (q.decoys !== undefined) {
    list(q.decoys, path + ".decoys", 5);
    q.decoys.forEach((a) => {
      value(a, path + ".decoys", q.type === "arrange" ? 36 : 175);
      if (q.type === "arrange") ensure(!/\s/.test(a), path + ".decoys");
    });
    unique(
      q.decoys.map((a) => normalized(a)),
      path + ".decoys",
    );
  }
  if (q.replacements !== undefined) {
    list(q.replacements, path + ".replacements", 6);
    ensure(q.replacements.length >= 2 && tilesFor(q.prompt).length >= 2, path + ".replacements");
    q.replacements.forEach((a) => value(a, path + ".replacements", 70));
    unique(
      q.replacements.map((a) => normalized(a)),
      path + ".replacements",
    );
  }
  if (q.type === "sort") {
    ensure(!q.options && !q.answer && !q.accepted, path);
    list(q.groups, path + ".groups", 2);
    ensure(q.groups.length === 2, path + ".groups");
    for (const g of q.groups) {
      shape(g, "label items", path);
      value(g.label, path, 50);
      list(g.items, path + ".items", 5);
      g.items.forEach((w) => value(w, path, 90));
    }
    unique(
      q.groups.map((g) => normalized(g.label)),
      path + ".groups",
    );
    unique(
      q.groups.flatMap((g) => g.items.map((w) => normalized(w))),
      path + ".items",
    );
  } else if (q.type === "dialogue") {
    ensure(!q.options && !q.answer && !q.accepted, path);
    list(q.turns, path + ".turns", 6);
    ensure(q.turns.length >= 3, path + ".turns");
    q.turns.forEach((t) => value(t, path + ".turns", 175));
    unique(
      [...q.turns, ...(q.decoys || [])].map((w) => normalized(w)),
      path + ".turns",
    );
  } else if (q.type === "pairs") {
    ensure(!q.options && !q.answer && !q.accepted, path);
    list(q.pairs, path + ".pairs", 6);
    ensure(q.pairs.length >= 2, path + ".pairs", "Añade entre 2 y 6 parejas.");
    for (const pair of q.pairs) {
      shape(pair, "es en", path + ".pairs");
      for (const lang of ["es", "en"])
        value(pair[lang], path + ".pairs." + lang, lang === "es" ? 120 : 90);
    }
    for (const lang of ["es", "en"])
      unique(
        q.pairs.map((p) => normalized(p[lang])),
        path + ".pairs." + lang,
      );
  } else if (["single", "match"].includes(q.type)) {
    list(q.options, path + ".options", 10);
    ensure(q.options.length >= 2 && !q.accepted, path + ".options");
    for (const opt of q.options) {
      shape(opt, "id text", path);
      key(opt.id, path + ".options.id");
      value(opt.text, path + ".options.text");
    }
    unique(
      q.options.map((o) => o.id),
      path,
    );
    unique(
      q.options.map((o) => normalized(o.text, q)),
      path,
    );
    ensure(
      q.options.some((o) => o.id === q.answer),
      path + ".answer",
      "La opción indicada no existe. Elige una opción de esta pregunta.",
    );
  } else if (openTask(q)) {
    value(q.model, path + ".model", q.type === "writing" ? 6000 : 3500);
    list(q.checklist, path + ".checklist", 10);
    q.checklist.forEach((c) => value(c, path));
    ensure(!q.options && !q.answer && !q.accepted, path);
  } else {
    list(q.accepted, path + ".accepted", 20);
    q.accepted.forEach((a) => value(a, path, 250));
    ensure(!q.options && !q.answer, path);
    if (q.type === "arrange") {
      const words = tilesFor(q.accepted[0]);
      const bank = [...words, ...(q.decoys || [])].map((w) => normalized(w));
      ensure(
        words.length >= 2 &&
          words.length <= 18 &&
          new Set(words.map((w) => normalized(w))).size > 1 &&
          q.accepted.every((a) => {
            const pool = [...bank],
              tokens = tilesFor(a);
            return (
              tokens.length === words.length &&
              tokens.every((w) => {
                const i = pool.indexOf(normalized(w));
                if (i < 0) return false;
                pool.splice(i, 1);
                return true;
              })
            );
          }),
        path + ".accepted",
        "Usa de 2 a 18 palabras y las mismas fichas en cada variante.",
      );
    }
    if (["translation", "correction"].includes(q.type))
      ensure(
        q.accepted.every((a) => /[a-z]/i.test(a)),
        path + ".accepted",
      );
  }
}
export function validateLesson(pack, profiles = []) {
  const t = pack?.topic;
  shape(pack, "schemaVersion kind topic questions sets drills patterns", "lesson");
  ensure(pack.schemaVersion === 1 && pack.kind === "lesson", "schemaVersion", "Usa lesson v1.");
  shape(
    t,
    "id slug module title access routes objectives blocks level minutes order summary",
    "topic",
  );
  if (t.summary !== undefined) value(t.summary, "topic.summary", 420);
  key(t.id, "topic.id");
  key(t.slug, "topic.slug");
  value(t.module, "topic.module", 100);
  bilingual(t.title, "topic.title");
  ensure(["plus", "free"].includes(t.access), "topic.access");
  list(t.routes, "topic.routes");
  ensure(
    t.routes.every((id) => profiles.some((r) => r.id === id)),
    "topic.routes",
    "Certificado desconocido.",
  );
  if (t.routes.some(isJunior) || Object.hasOwn(juniorLevels, t.level))
    ensure(
      t.routes.length === 1 &&
        isJunior(t.routes[0]) &&
        profiles.some((p) => p.id === t.routes[0] && p.level === t.level),
      "topic.level",
    );
  if (t.level !== undefined)
    ensure(
      ["Bases", "A2", "B1", "B2", "C1", "Ampliación", ...Object.keys(juniorLevels)].includes(
        t.level,
      ),
      "topic.level",
    );
  for (const k of ["minutes", "order"])
    if (t[k] !== undefined)
      ensure(Number.isInteger(t[k]) && t[k] >= 0 && t[k] < 10000, "topic." + k);
  const objectives = Object.keys(t.objectives || {});
  list(objectives, "objectives", 20);
  for (const id of objectives) {
    ensure(/^[a-z][a-zA-Z0-9_-]{0,40}$/.test(id), "objectives." + id);
    bilingual(t.objectives[id], "objectives." + id);
  }
  list(t.blocks, "blocks", 40);
  t.blocks.forEach((b, i) => {
    const p = "blocks[" + i + "]";
    shape(b, "kind heading rows", p);
    ensure(Object.hasOwn(blockTypes, b.kind), p);
    bilingual(b.heading, p + ".heading");
    list(b.rows, p + ".rows", 40);
    b.rows.forEach((r, j) => bilingual(r, p + ".rows[" + j + "]"));
  });
  for (const kind of ["use", "form", "mistakes", "worked", "takeaway", "contrast", "examples"])
    ensure(
      t.blocks.some((b) => b.kind === kind),
      "blocks",
      "Añade el bloque " + blockTypes[kind] + ".",
    );
  if (pack.patterns !== undefined) {
    list(pack.patterns, "patterns", 10);
    ensure(pack.patterns.length === 10, "patterns");
    const rows = pack.patterns.flatMap((r, n) => {
      const path = "patterns[" + n + "]";
      shape(r, "objective es frame forms lead reply terms alternatives variants", path);
      ensure(Object.hasOwn(t.objectives, r.objective), path + ".objective");
      for (const k of ["es", "frame", "lead"]) value(r[k], path + "." + k, 140);
      if (r.reply !== undefined) value(r.reply, path + ".reply", 140);
      ensure(
        r.es.includes("@") && r.frame.includes("@") && r.frame.split("___").length === 2,
        path + ".frame",
      );
      list(r.forms, path + ".forms", 3);
      ensure(r.forms.length === 3, path + ".forms");
      r.forms.forEach((x) => {
        value(x, path + ".forms", 32);
        ensure(x.trim().split(/\s+/).length <= 4, path + ".forms");
      });
      unique(
        r.forms.map((x) => normalized(x)),
        path + ".forms",
      );
      list(r.terms, path + ".terms", 10);
      ensure(r.terms.length === 10, path + ".terms");
      if (r.alternatives !== undefined) {
        list(r.alternatives, path + ".alternatives", 8);
        r.alternatives.forEach((a) => value(a, path + ".alternatives", 140));
      }
      if (r.variants !== undefined) {
        list(r.variants, path + ".variants", 15);
        ensure(r.variants.length === 15, path + ".variants");
        for (const v of r.variants) {
          ensure(Array.isArray(v) && v.length === 2, path + ".variants");
          for (const line of v) {
            value(line, path + ".variants", 140);
            ensure(line.includes("@"), path + ".variants");
          }
          ensure(v[1].split("___").length === 2, path + ".variants");
        }
      }
      return r.terms.flatMap((pair, i) => {
        ensure(Array.isArray(pair) && pair.length === 2, path + ".terms");
        for (const word of pair) value(word, path + ".terms", 70);
        return Array.from({ length: 1 + (r.variants?.length || 0) }, (_, variant) => {
          const result = sentence(r, i, variant);
          ensure(
            tilesFor(result.en).length <= 18 && result.es.length <= 120 && result.en.length <= 90,
            path + ".terms",
          );
          return result;
        });
      });
    });
    for (const lang of ["es", "en"])
      unique(
        rows.map((r) => normalized(r[lang], { ignorePunctuation: true })),
        "patterns." + lang,
      );
  }
  list(pack.questions, "questions", 500);
  pack.questions.forEach((q, i) => validateQuestion(q, "questions[" + i + "]", t));
  unique(
    pack.questions.map((q) => q.id),
    "questions",
  );
  unique(
    pack.questions.map((q) => normalized(q.prompt)),
    "questions",
  );
  if (pack.drills !== undefined) {
    list(pack.drills, "drills", 300);
    pack.drills.forEach((q, i) => {
      validateQuestion(q, "drills[" + i + "]", t);
      ensure(q.stage !== "selfTest", "drills[" + i + "].stage");
    });
    unique(
      [...pack.questions, ...pack.drills].map((q) => q.id),
      "drills",
    );
  }
  list(pack.sets, "sets", 100);
  unique(
    pack.sets.map((s) => s.id),
    "sets",
  );
  const membership = [];
  for (const s of pack.sets) {
    shape(s, "id stage questionIds", "sets");
    key(s.id, "sets.id");
    ensure(Object.hasOwn(stages, s.stage), "sets.stage");
    list(s.questionIds, "sets.questionIds");
    ensure(
      s.questionIds.length === (s.stage === "selfTest" ? 10 : 5),
      s.id,
      "Usa 5 preguntas por bloque o 10 para el test.",
    );
    for (const id of s.questionIds)
      ensure(
        pack.questions.some((q) => q.id === id && q.stage === s.stage),
        s.id,
        "Falta una pregunta de esta etapa.",
      );
    membership.push(...s.questionIds);
  }
  unique(membership, "sets");
  ensure(membership.length === pack.questions.length, "sets", "Asigna todas las preguntas.");
  for (const stage of Object.keys(stages)) {
    const count = pack.questions.filter((q) => q.stage === stage).length;
    ensure(count >= 10 && count % 10 === 0, stage, "Prepara grupos de 10 preguntas por nivel.");
  }
  ensure(
    objectives.every((id) => pack.questions.some((q) => q.objective === id)),
    "objectives",
    "Hay objetivos sin practicar.",
  );
  return pack;
}
export function validatePaper(p, profiles = []) {
  shape(
    p,
    "kind schemaVersion id slug title route minutes access description questions component mock programme training deck",
    "paper",
  );
  ensure(p.kind === "paper" && p.schemaVersion === 1, "paper");
  key(p.id, "id");
  key(p.slug, "slug");
  value(p.title, "title");
  value(p.description, "description");
  ensure(profiles.some((r) => r.id === p.route) && ["plus", "free"].includes(p.access), "route");
  ensure(Number.isInteger(p.minutes) && p.minutes <= 240 && p.minutes > 0, "minutes");
  if (p.component !== undefined || profiles.find((r) => r.id === p.route)?.level) {
    const profile = profiles.find((r) => r.id === p.route);
    ensure(Number.isInteger(p.component) && !!profile.parts[p.component], "component");
  }
  if (p.training !== undefined) {
    ensure(
      !p.mock &&
        ["support", "vocabulary", "recall", "dictation", "conversation"].includes(p.training),
      "training",
    );
    key(p.deck, "deck");
    if (p.training === "vocabulary")
      ensure(
        p.questions?.every((q) => q.card),
        "cards",
      );
  } else ensure(p.deck === undefined, "deck");
  if (p.mock !== undefined) {
    value(p.mock, "mock", 75);
    ensure(Number.isInteger(p.component), "component");
  }
  list(p.questions, "questions", 250);
  const recordings = new Set();
  for (const q of p.questions) {
    if (q?.audioFrom !== undefined) {
      ensure(!q.audio && !q.transcript && recordings.has(q.audioFrom), "audioFrom");
    }
    if (q?.audio) recordings.add(q.id);
  }
  p.questions.forEach((q, i) => validateQuestion(q, "questions[" + i + "]", p, true));
  unique(
    p.questions.map((q) => q.id),
    "questions",
  );
  unique(
    p.questions.map((q) => normalized(q.prompt)),
    "questions",
  );
  if (p.programme !== undefined) {
    shape(p.programme, "continuous individual help cues order", "programme");
    for (const field of ["continuous", "individual", "help"]) {
      value(p.programme[field], "programme." + field, field === "help" ? 500 : 60);
    }
    programmeParts(p);
  }
  return p;
}
export function validateProfile(p) {
  shape(
    p,
    "kind schemaVersion id title short description condition url parts level tips samples",
    "route",
  );
  ensure(p.kind === "route" && p.schemaVersion === 1, "route");
  key(p.id, "route.id");
  for (const k of ["title", "short", "description", "url", "condition"]) value(p[k], k);
  ensure(/^https:\/\/[a-z0-9.-]+\//.test(p.url), "url");
  list(p.parts, "parts", 20);
  if (isJunior(p.id))
    ensure(juniorRoutes[Object.keys(juniorLevels).indexOf(p.level)] === p.id, "level");
  else if (p.level !== undefined) ensure(["A2", "B1", "B2", "C1"].includes(p.level), "level");
  if (p.samples !== undefined) {
    value(p.samples, "samples");
    ensure(/^https:\/\/[a-z0-9.-]+\//.test(p.samples), "samples");
  }
  if (p.tips !== undefined) {
    list(p.tips, "tips", 20);
    ensure(p.tips.length === p.parts.length, "tips");
    p.tips.forEach((tip) => value(tip, "tips"));
  }
  for (const r of p.parts) {
    ensure(Array.isArray(r) && r.length === 3, "parts");
    r.forEach((c) => value(c, "parts"));
  }
  return p;
}
export function validateBatch(input, profiles = []) {
  let packs = [input];
  if (input?.kind === "grammar-bank") {
    shape(input, "kind schemaVersion lessons", "bank");
    ensure(input.schemaVersion === 1, "bank.schemaVersion");
    list(input.lessons, "lessons", 120);
    packs = input.lessons;
  }
  let size = 0;
  packs.forEach((p, index) => {
    try {
      if (p?.kind === "paper" && input.kind === "paper") validatePaper(p, profiles);
      else if (p?.kind === "route" && input.kind === "route") validateProfile(p);
      else validateLesson(p, profiles);
      size += 1 + (p.drills?.length || 0) + (p.questions?.length || 0) + (p.sets?.length || 0);
    } catch (e) {
      throw new RequestError((packs.length > 1 ? "lessons[" + index + "]." : "") + e.message, 422);
    }
  });
  ensure(size <= 5000, "JSON", "Divide el archivo en lotes de hasta 5.000 registros.");
  unique(
    packs.map((p) => p.topic?.id || p.id),
    "id",
  );
  unique(
    packs.map((p) => p.topic?.slug || p.slug),
    "slug",
  );
  return packs;
}
