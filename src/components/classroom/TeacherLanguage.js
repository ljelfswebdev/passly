"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { request } from "@/lib/client";
import { InterfaceLanguage } from "../ui/Language";

export default function TeacherLanguage({ lang, label, messages, retryError, children }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, fail] = useState("");
  function translate(message) {
    if (lang !== "en") return message;
    return Object.hasOwn(messages, message) ? messages[message] : retryError;
  }
  function choose(language) {
    if (language === lang || busy) return;
    fail("");
    start(async () => {
      try {
        await request("classes/language", { language });
        router.refresh();
      } catch (e) {
        fail(translate(e.message));
      }
    });
  }
  return (
    <InterfaceLanguage.Provider value={{ lang, t: translate }}>
      <div className="teacher-screen" lang={lang}>
        <div className="container flex flex-wrap items-center justify-end gap-x-3 gap-y-2 pt-5 print:hidden">
          <span className="text-sm font-semibold text-muted">{label}</span>
          <div
            role="group"
            aria-label={label}
            aria-busy={busy}
            className="inline-flex rounded-2xl border border-line bg-surface p-1"
          >
            {["es", "en"].map((code) => (
              <button
                key={code}
                type="button"
                lang={code}
                disabled={busy}
                aria-pressed={lang === code}
                onClick={() => choose(code)}
                className="min-h-11 rounded-xl px-4 text-sm font-bold hover:bg-tint aria-pressed:bg-brand aria-pressed:text-white disabled:cursor-wait"
              >
                {code === "es" ? "Español" : "English"}
              </button>
            ))}
          </div>
          {error && (
            <p className="text-error text-sm" role="alert">
              {error}
            </p>
          )}
        </div>
        {children}
      </div>
    </InterfaceLanguage.Provider>
  );
}
