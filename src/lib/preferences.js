export const consentKey = "politest_consent";
export function preferenceChoice() {
  try {
    const entry = document.cookie.split("; ").find((x) => x.startsWith(consentKey + "="));
    const value = entry?.slice(consentKey.length + 1);
    return value === "allow" || value === "essential" ? value : null;
  } catch {
    return null;
  }
}
export function readPreference(name) {
  try {
    if (preferenceChoice() === "allow") return localStorage.getItem("politest:" + name);
  } catch {}
  return null;
}
export function savePreference(name, value) {
  try {
    if (preferenceChoice() === "allow") localStorage.setItem("politest:" + name, value);
  } catch {}
}
export function removePreferences() {
  try {
    localStorage.removeItem("politest:lang");
    localStorage.removeItem("politest:theme");
  } catch {}
}
export function choosePreferences(allow) {
  try {
    document.cookie =
      consentKey +
      "=" +
      (allow ? "allow" : "essential") +
      "; Path=/; Max-Age=15552000; SameSite=Lax" +
      (location.protocol === "https:" ? "; Secure" : "");
    if (allow && preferenceChoice() === "allow")
      savePreference("theme", document.documentElement.dataset.theme || "light");
    else removePreferences();
  } catch {
    if (!allow) removePreferences();
  }
}
