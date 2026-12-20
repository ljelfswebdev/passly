import { juniorRoutes, palette } from "./juniors.js";

export const adventureLabels = {
  map: ["Adventure map", "Mapa de aventuras"],
  play: ["Start mission", "Empezar misión"],
  continue: ["Resume mission", "Continuar misión"],
  collect: ["Collection", "Colección"],
  played: ["Rounds played", "Rondas jugadas"],
  family: ["Family dashboard", "Panel familiar"],
  team: ["Team game", "Juego en equipo"],
  swap: ["Shared screen roles", "Roles en pantalla compartida"],
  personal: ["Individual follow-up", "Reto individual"],
  example: ["Worked example", "Ejemplo guiado"],
  try: ["Repair instruction", "Instrucción de corrección"],
  fixed: ["Successful repair", "Corrección conseguida"],
  check: ["Check", "Comprobar"],
  next: ["Next", "Siguiente"],
  exit: ["Go back", "Volver"],
  finish: ["Finish", "Finalizar"],
  done: ["Completed", "Completado"],
  again: ["Practise misses", "Practicar fallos"],
  unseen: ["First try", "Primer intento"],
  assisted: ["With support", "Con ayuda"],
  recall: ["Recall on a later day", "Recuerdo otro día"],
  self: ["Self assessment", "Autoevaluación"],
  model: ["Model answer", "Respuesta de ejemplo"],
  partner: ["Speaking turn", "Turno oral"],
  retry: ["Speak again", "Volver a hablar"],
  detail: ["Details", "Detalles"],
  home: ["Off-screen prompt", "Propuesta sin pantalla"],
  bridge: ["Exam practice note", "Relación con el examen"],
  paintSkill: ["Painting skill", "Destreza al colorear"],
  pictureSkill: ["Picture skill", "Destreza con imágenes"],
  huntSkill: ["Word search skill", "Destreza de búsqueda"],
  grammarSkill: ["Grammar skill", "Destreza gramatical"],
  speakingSkill: ["Speaking skill", "Destreza oral"],
  cardsSkill: ["Vocabulary skill", "Destreza léxica"],
  choose: ["Choose a souvenir", "Elegir recuerdo"],
  colourReview: ["Colour review instruction", "Indicación de repaso de colores"],
  wordReview: ["Word review instruction", "Indicación de repaso de palabras"],
  skip: ["Skip turn", "Pasar turno"],
  help: ["Hint", "Pista"],
  correct: ["Positive feedback", "Acierto"],
};

export const weeklyTeacherLabels = {
  nameEs: ["Assignment type in Spanish", "Tipo de tarea en español"],
  nameEn: ["Assignment type in English", "Tipo de tarea en inglés"],
  helpEs: ["Teacher guidance in Spanish", "Guía docente en español"],
  helpEn: ["Teacher guidance in English", "Guía docente en inglés"],
};

export const weeklyLabels = {
  badge: ["Weekly heading", "Título semanal"],
  begin: ["Start investigation", "Empezar investigación"],
  rules: ["How to play", "Cómo jugar"],
  focus: ["Skills to practise", "Destrezas para practicar"],
  clue: ["Clue", "Pista del caso"],
  unlock: ["Reveal a clue", "Descubrir una pista"],
  solve: ["Final deduction", "Deducción final"],
  solved: ["Case solved", "Caso resuelto"],
  collection: ["Case archive", "Archivo de casos"],
  nextWeek: ["Next release", "Próximo estreno"],
  explanation: ["Family guidance", "Orientación familiar"],
  art: ["Detective illustration", "Descripción de la ilustración"],
};

export const finaleLabels = {
  first: ["First clue in English", "Primera pista en inglés"],
  second: ["Second clue in English", "Segunda pista en inglés"],
  third: ["Third clue in English", "Tercera pista en inglés"],
  prompt: ["Final question", "Pregunta final"],
  choices: ["Three options separated by |", "Tres opciones separadas por |"],
  answer: ["Solution", "Solución"],
  help: ["Spanish hint", "Ayuda en español"],
  why: ["Reasoning", "Explicación"],
  ending: ["Story ending", "Desenlace"],
  home: ["Speaking challenge", "Reto oral"],
  prize: ["Detective badge", "Insignia de detective"],
};

export const caseLabels = {
  title: ["Case title", "Título del caso"],
  opening: ["Mission brief", "Introducción del caso"],
  ...finaleLabels,
  target: ["Deduction skill", "Destreza de deducción"],
};

export const chapterLabels = {
  title: ["Chapter title", "Título"],
  opening: ["Story introduction", "Inicio de la historia"],
  example: ["Worked example", "Ejemplo resuelto"],
  ending: ["Story ending", "Desenlace"],
  skill: ["Exam skill and part", "Destreza y parte del examen"],
  home: ["Family activity", "Actividad en familia"],
  prize: ["Souvenir symbol", "Símbolo del recuerdo"],
  scene: ["Illustration number (1–9)", "Número de ilustración (1–9)"],
  description: ["Picture description in English", "Descripción del dibujo en inglés"],
};

export const turnLabels = {
  kind: ["Activity", "Actividad"],
  target: ["Skill to revisit", "Destreza para repasar"],
  prompt: ["English challenge", "Reto en inglés"],
  visual: ["Picture cues", "Pistas visuales"],
  help: ["Spanish hint", "Pista en español"],
  why: ["Explanation", "Explicación"],
  choices: ["Options separated by |", "Opciones separadas por |"],
  answer: ["Answer or model", "Solución o modelo"],
  minimum: ["Minimum word count", "Número mínimo de palabras"],
  passage: ["Story or dialogue in English", "Historia o diálogo en inglés"],
  sequence: ["Picture sequence (scene numbers)", "Secuencia de dibujos (números de ilustración)"],
};

export function adventureId(route, stop) {
  return route + "-adventure-" + stop;
}

export function journey(history, route, chapters) {
  const personal = history.filter((a) => a.route === route && !a.team && !a.story?.week);
  const stops = chapters.map((chapter, stop) => {
    const rounds = personal.filter((a) => a.source === adventureId(route, stop));
    const saved = rounds.find((a) => a.submitted && a.completed);
    return {
      stop,
      title: chapter.title,
      prize: saved?.souvenir || chapter.prize,
      skill: chapter.skill,
      home: chapter.home,
      scene: chapter.scene,
      description: chapter.description,
      length: chapter.turns.length,
      saved,
      draft: rounds.find((a) => !a.submitted),
    };
  });
  const draft =
    personal.find((a) => !a.submitted && a.story) || personal.find((a) => !a.submitted && a.casual);
  const next = stops.find((s) => !s.saved) || stops[0];
  return { stops, next, draft };
}

// A revealed answer is practice. Require a different item on a later day
// before treating an earlier difficulty as recalled independently.
export function skillHistory(history, route) {
  const skills = new Map();
  const rounds = history
    .filter((a) => a.route === route && a.submitted && a.casual && !a.team)
    .sort((a, b) => a.submitted - b.submitted);
  let spoken = 0;
  let repaired = 0;
  for (const round of rounds) {
    for (const item of round.results) {
      if (item.spoken) spoken++;
      if (item.repaired) repaired++;
      if (!item.skill || item.open || item.skipped || round.rehearsal) continue;
      const prior = skills.get(item.skill);
      const state = { ...item, attempt: round._id, day: round.localDay };
      // Earlier editions stored the quick-game kind only on the original
      // attempt. Keep it when a later review is itself missed or hinted.
      if (!state.practiceKind && prior?.practiceKind && item.id?.startsWith("recall-")) {
        state.practiceKind = prior.practiceKind;
      }
      if (!item.correct || item.helped) {
        skills.set(item.skill, { ...state, due: true });
      } else if (!prior?.due) {
        skills.set(item.skill, { ...state, recalled: prior?.recalled });
      } else if (prior.day < round.localDay && prior.id !== item.id && !round.rehearsal) {
        skills.set(item.skill, { ...state, recalled: true });
      }
    }
  }
  const rows = Array.from(skills.values());
  return {
    spoken,
    repaired,
    due: rows.filter((s) => s.due),
    independent: rows.filter((s) => !s.due),
  };
}

export function paintedParts(questions, answers) {
  const painted = {};
  for (const item of questions) {
    if (item.play?.kind !== "paint") continue;
    const brush = item.options.find((o) => o.id === answers[item.id]);
    if (brush) painted[item.play.part] = palette[brush.text];
  }
  return painted;
}

export function worldNumber(route) {
  return Math.max(0, juniorRoutes.indexOf(route));
}
