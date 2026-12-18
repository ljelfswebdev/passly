import { juniorLevels } from "../learning/juniors.js";
import { certificates } from "../blog/shared.js";

export const exams = [
  certificates.b1,
  juniorLevels.Starters,
  certificates.b2,
  juniorLevels.Movers,
  certificates.c1,
  juniorLevels.Flyers,
  certificates.a2,
];

export const scenes = {
  robot: "Un robot sonriente con dos ojos, dos brazos y una antena roja.",
  moon: "Una luna creciente amarilla dormida entre estrellas por la noche.",
  rocket: "Un cohete blanco y rojo que despega hacia las estrellas.",
};

// Both cycles run independently of the seven exams, even with a single exam selected.
export function socialDesign(position) {
  if (position % 2 === 1) return "reel";
  const index = position / 2;
  const scene = Object.keys(scenes)[Math.floor(index / 3) % Object.keys(scenes).length];
  return [scene, "quiz", "fix"][index % 3];
}

// The whole country stays eligible. Move the emphasis so the same large cities
// do not dominate every search. Include both island groups and autonomous cities.
const regions = [
  ["Andalucía", "Comunidad de Madrid", "Galicia", "Canarias", "Aragón"],
  ["Cataluña", "Castilla y León", "Región de Murcia", "País Vasco", "Ceuta"],
  ["Comunitat Valenciana", "Asturias", "Castilla-La Mancha", "Illes Balears", "Navarra"],
  ["Extremadura", "Cantabria", "La Rioja", "Melilla"],
];

export function target(settings, kind, position = 0, plannedFocus = "") {
  const context = {
    country: "España",
    area: settings.city || "Toda España",
    exams: settings.focus ? [settings.focus] : exams,
  };
  if ((kind === "research" || kind === "profiles") && !settings.city) {
    context.priorityRegions = regions[position % regions.length];
  }
  if (kind === "article" || kind === "social") {
    const offset = kind === "social" ? 3 : 0;
    const focus = settings.focus || plannedFocus || exams[(position + offset) % exams.length];
    context.focus = focus;
    context.audience = Object.values(juniorLevels).includes(focus)
      ? "Familias y docentes de inglés infantil"
      : "Estudiantes adultos y docentes";
  }
  return context;
}

export function blogExam(focus) {
  return ["a2", "b1", "b2", "c1"].find((key) => certificates[key] === focus) || "general";
}
