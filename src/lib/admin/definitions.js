export const blockTypes = {
  objective: "Objetivo",
  use: "Usos",
  form: "Estructura",
  contrast: "Contraste",
  examples: "Ejemplos",
  timeline: "Cronología",
  mistakes: "Errores",
  worked: "Caso resuelto",
  takeaway: "Resumen",
};
export const questionTypes = {
  single: "Opción única",
  gap: "Completar",
  order: "Ordenar por escrito",
  match: "Asociar",
  correction: "Corregir",
  translation: "Traducción",
  pairs: "Unir parejas",
  sort: "Clasificar tarjetas",
  dialogue: "Reconstruir diálogo",
  arrange: "Ordenar palabras",
  writing: "Escritura",
  speaking: "Expresión oral",
};
export const templates = {
  tense: ["objective", "use", "form", "examples", "contrast", "mistakes", "worked", "takeaway"],
  comparison: [
    "objective",
    "contrast",
    "form",
    "examples",
    "use",
    "mistakes",
    "worked",
    "takeaway",
  ],
  preposition: ["use", "form", "contrast", "examples", "mistakes", "worked", "takeaway"],
  vocabulary: [
    "objective",
    "use",
    "examples",
    "form",
    "contrast",
    "mistakes",
    "worked",
    "takeaway",
  ],
};
export const adminMenu = {
  "": "Inicio",
  paginas: "Páginas",
  menus: "Menús",
  formularios: "Formularios",
  envios: "Envíos",
  temario: "Temario",
  preguntas: "Preguntas",
  simulacros: "Simulacros",
  certificados: "Certificados",
  blog: "Blog",
  importar: "Importar JSON",
  informes: "Avisos",
  alumnos: "Alumnos",
  ingresos: "Alumnos e ingresos",
  marketing: "Marketing",
  precios: "Precios",
  ajustes: "Ajustes",
  estilos: "Guía visual",
};
export const roles = {
  admin: ["edit", "review", "support", "settings", "billing"],
  editor: ["edit"],
  reviewer: ["review"],
  support: ["support"],
  billing: ["billing"],
  student: [],
};
export function can(user, task) {
  return roles[user?.role]?.includes(task) ?? false;
}
export function orderItems(items, index, to) {
  const list = [...items];
  list.splice(to, 0, ...list.splice(index, 1));
  return list;
}
