// Detect the current trial notices without flagging the conditional registration
// and pricing messages that disappear when their services are enabled.
export function trialPages(settings) {
  const pages = {
    general: settings.general?.notice,
    clases: settings.classroom?.joinNote,
  };
  for (const key of ["aviso-legal", "privacidad", "condiciones", "cookies"]) {
    pages[key] = settings[key]?.sections?.flat().join(" ");
  }
  const trial =
    /versión de prueba|en fase de prueba|está(?:n)? en pruebas|pendientes de publicación|actualmente no admitimos pagos|no se aceptan pagos/i;
  return Object.keys(pages).filter((key) => trial.test(pages[key] || ""));
}
