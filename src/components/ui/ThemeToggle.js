"use client";

import { savePreference } from "@/lib/preferences";
import { useLanguage } from "./Language";

export default function ThemeToggle({ className = "" }) {
  const english = useLanguage().lang === "en";
  const darkLabel = english ? "Switch to dark mode" : "Activar modo oscuro";
  const lightLabel = english ? "Switch to light mode" : "Activar modo claro";

  function toggle() {
    const root = document.documentElement;
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    savePreference("theme", next);
  }

  return (
    <button type="button" onClick={toggle} className={"theme-toggle " + className}>
      <span className="sr-only theme-dark-label">{darkLabel}</span>
      <span className="sr-only theme-light-label">{lightLabel}</span>
      <svg
        aria-hidden="true"
        width="22"
        height="22"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        <path className="theme-moon" d="M20.8 14A9.1 9.1 0 0 1 10 3.2 9.1 9.1 0 1 0 20.8 14Z" />
        <g className="theme-sun">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </g>
      </svg>
    </button>
  );
}
