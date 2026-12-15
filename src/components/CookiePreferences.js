"use client";
import { useState, useEffect, useRef } from "react";
import Link from "@/components/SiteLink";
import { choosePreferences, preferenceChoice } from "@/lib/preferences";

export default function CookiePreferences({ copy }) {
  const [open, setOpen] = useState(false);
  const manage = useRef(null);
  const banner = useRef(null);
  const [revisiting, setRevisiting] = useState(false);
  useEffect(() => {
    if (!preferenceChoice()) setOpen(true);
  }, []);
  useEffect(() => {
    if (open && revisiting) banner.current?.focus({ preventScroll: true });
  }, [open, revisiting]);
  function decide(allow) {
    choosePreferences(allow);
    setOpen(false);
    if (revisiting) manage.current.focus({ preventScroll: true });
    setRevisiting(false);
  }
  return (
    <>
      <button
        type="button"
        ref={manage}
        className="font-bold underline underline-offset-4 hover:text-white"
        aria-expanded={open}
        onClick={() => {
          setRevisiting(true);
          setOpen(true);
          banner.current?.focus({ preventScroll: true });
        }}
      >
        {copy.manage}
      </button>
      {open && (
        <aside
          ref={banner}
          tabIndex={-1}
          aria-labelledby="cookie-title"
          className={
            "cookie-panel grid gap-4 rounded-panel border border-line bg-surface p-5 text-left text-sm text-primary shadow-lift " +
            (revisiting
              ? "fixed bottom-4 left-4 z-[60] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[400px] overflow-auto"
              : "w-full items-center md:grid-cols-[auto_1fr_auto]")
          }
        >
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-tint text-secondary">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <path
                  d="M21.8 12A10 10 0 1 1 12 2a5 5 0 0 0 5 5 5 5 0 0 0 4.8 5Z"
                  strokeLinejoin="round"
                />
                <path
                  d="M7 10h.01M13 12h.01M9 16h.01M16 17h.01"
                  strokeLinecap="round"
                  strokeWidth="2.8"
                />
              </svg>
            </span>
            <h2 className="h5" id="cookie-title">
              {copy.title}
            </h2>
          </div>
          <p className="text-muted">
            {copy.copy}{" "}
            <Link className="text-link" href="/cookies">
              {copy.policy}
            </Link>
          </p>
          <div className="grid gap-2.5">
            <button className="btn btn-primary w-full" type="button" onClick={() => decide(true)}>
              {copy.accept}
            </button>
            <button className="btn btn-primary w-full" type="button" onClick={() => decide(false)}>
              {copy.reject}
            </button>
          </div>
        </aside>
      )}
    </>
  );
}
