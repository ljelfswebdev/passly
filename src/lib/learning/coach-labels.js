// Functional labels for the account controls, also used by the bilingual editor.
// Lesson explanations and scoring guidance always come from the published catalogue.
export const coachLabels = {
  setup: ["Set up my plan", "Configurar mi plan"],
  savePlan: ["Create my session", "Preparar mi sesión"],
  date: ["Exam date (optional)", "Fecha del examen (opcional)"],
  general: ["General test", "Test general"],
  startTest: ["Start test", "Empezar test"],
  readiness: ["Exam preparation", "Preparación por examen"],
  strengths: ["Strongest area", "Punto fuerte"],
  priority: ["Next priority", "Qué reforzar"],
  evidence: ["Latest unassisted attempt per activity", "Último intento sin pistas por actividad"],
  noEvidence: ["No objective scores yet", "Sin resultados objetivos todavía"],
  weekly: ["Weekly report", "Informe semanal"],
  thisWeek: ["This week", "Esta semana"],
  lastWeek: ["Previous week", "Semana anterior"],
  activeDays: ["Study days", "Días de estudio"],
  sessions: ["Sessions", "Sesiones"],
  accuracy: ["Correct answers", "Aciertos"],
  recurring: ["Recurring mistakes", "Errores frecuentes"],
  family: ["Family dashboard", "Panel familiar"],
  milestones: ["Achievements", "Logros"],
  first: ["First session", "Primera sesión"],
  best: ["Personal best", "Mejor resultado"],
  weeklyGoal: ["Weekly goal reached", "Objetivo semanal alcanzado"],
  certificate: ["Passly practice completion", "Certificado de finalización de práctica · Passly"],
  printAward: ["Print or save PDF", "Imprimir o guardar PDF"],
  offline: ["Offline practice", "Práctica sin conexión"],
  topicChoice: ["Free topic", "Tema gratuito"],
  worksheet: ["Download exercise", "Descargar ejercicio"],
  saveAnswers: ["Save answers", "Guardar respuestas"],
  uploadAnswers: ["Import answers", "Importar respuestas"],
  offlineSteps: [
    "Open the HTML file offline. Save the answers and import the JSON here when you reconnect.",
    "Abre el archivo HTML sin conexión. Guarda las respuestas e importa el JSON aquí al volver a conectarte.",
  ],
  offlineInvalid: ["Check the answer file", "Revisa el archivo de respuestas"],
  mistakes: ["Common mistakes", "Errores compartidos"],
  suggestion: ["Suggested homework", "Tarea recomendada"],
};

export function coachControls(studio, english = false) {
  return Object.fromEntries(
    Object.entries(coachLabels).map(([key, labels]) => [
      key,
      english ? labels[0] : studio?.[key] || labels[1],
    ]),
  );
}
