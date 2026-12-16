"use client";

import Link from "./SiteLink";
import HeaderLinks from "./HeaderLinks";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Brand, Action } from "./ui/Shared";
import ThemeToggle from "./ui/ThemeToggle";
import Icon from "./ui/Icon";

function MenuGlyph() {
  return (
    <span className="menu-glyph" aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}

export default function Header({ signedIn, nav, mobileLinks, descriptor, teacherLabel }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const header = useRef(null);
  const menu = useRef(null);
  const closeButton = useRef(null);
  const current = (url) =>
    path === url ||
    path.startsWith(url + "/") ||
    (url === "/requisitos" &&
      (path.startsWith("/certificados/") ||
        path === "/listening" ||
        path.startsWith("/simulacros"))) ||
    (url === "/gramatica" && path.startsWith("/practicar"))
      ? "page"
      : undefined;

  function showMenu(event) {
    // Give the dialog a return target on touch browsers that don't focus tapped buttons.
    event.currentTarget.focus({ preventScroll: true });
    menu.current.showModal();
    menu.current.querySelector("nav").scrollTop = 0;
    closeButton.current.focus({ preventScroll: true });
    setOpen(true);
  }

  useEffect(() => {
    const bar = header.current;
    const dialog = menu.current;
    // Clamp elastic scrolling on touch devices at both ends of the page.
    const position = () =>
      Math.max(
        0,
        Math.min(window.scrollY, document.documentElement.scrollHeight - window.innerHeight),
      );
    let anchor;
    let frame = 0;

    function reveal() {
      anchor = position();
      bar.removeAttribute("data-retracted");
    }
    function update() {
      frame = 0;
      const y = position();
      if (y <= bar.offsetHeight || dialog.open || bar.querySelector(":focus-visible")) {
        reveal();
        return;
      }
      // Measure from the last direction change so slow swipes count and tiny
      // trackpad reversals do not toggle the header repeatedly.
      const hidden = bar.hasAttribute("data-retracted");
      anchor = hidden ? Math.max(anchor, y) : Math.min(anchor, y);
      if (Math.abs(y - anchor) < (hidden ? 4 : 10)) return;
      bar.toggleAttribute("data-retracted", !hidden);
      anchor = y;
    }
    function onScroll() {
      if (!frame) frame = window.requestAnimationFrame(update);
    }
    reveal();
    bar.addEventListener("focusin", reveal);
    window.addEventListener("pageshow", reveal);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      bar.removeEventListener("focusin", reveal);
      window.removeEventListener("pageshow", reveal);
      window.removeEventListener("scroll", onScroll);
    };
  }, [path]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 72rem)");
    const dismiss = () => menu.current?.close();
    desktop.addEventListener("change", dismiss);
    window.addEventListener("popstate", dismiss);
    return () => {
      desktop.removeEventListener("change", dismiss);
      window.removeEventListener("popstate", dismiss);
    };
  }, []);

  return (
    <header
      ref={header}
      className="site-header fixed inset-x-0 top-0 z-50 border-b border-line bg-surface"
    >
      <div className="container">
        <div className="site-bar flex items-center justify-between gap-2">
          <Brand descriptor={descriptor} />
          <nav aria-label="Principal" className="hidden min-w-0 min-[72rem]:block">
            <HeaderLinks key={path} links={nav} current={current} />
          </nav>
          <div className="flex shrink-0 items-center gap-2 min-[72rem]:gap-4 xl:gap-6">
            <ThemeToggle className="theme-outside" />
            {signedIn ? (
              <Link
                href={teacherLabel ? "/profesores" : "/mi-cuenta"}
                className="btn btn-primary btn-small"
              >
                <Icon className="hidden min-[72rem]:block" name="user" size={19} />
                {teacherLabel || "Mi cuenta"}
              </Link>
            ) : (
              <>
                <div className="hidden items-center gap-4 min-[72rem]:flex xl:gap-6">
                  <Link
                    href="/login"
                    className="inline-flex min-h-11 items-center gap-2 font-bold hover:text-secondary"
                  >
                    <Icon name="user" size={19} />
                    Iniciar sesión
                  </Link>
                  <Action size="small" variant="primary" href="/registro" icon={null}>
                    Crear cuenta
                  </Action>
                </div>
                <div className="min-[72rem]:hidden">
                  <Action size="small" href="/diagnostico" icon={null}>
                    Test gratis
                  </Action>
                </div>
              </>
            )}
            <div className="min-[72rem]:hidden">
              <button
                type="button"
                aria-controls="movil"
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-label="Abrir menú"
                className="menu-toggle"
                onClick={showMenu}
              >
                <MenuGlyph />
              </button>
            </div>
          </div>
        </div>
      </div>
      <dialog
        ref={menu}
        id="movil"
        aria-label="Menú móvil"
        className="mobile-menu"
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target.closest("a")) event.currentTarget.close();
        }}
      >
        <div className="container">
          <div className="site-bar flex items-center justify-between border-b border-line">
            <Brand descriptor={descriptor} />
            <ThemeToggle className="theme-in-menu ml-auto mr-2" />
            <button
              type="button"
              ref={closeButton}
              className="menu-toggle"
              aria-label="Cerrar menú"
              onClick={() => menu.current.close()}
            >
              <MenuGlyph />
            </button>
          </div>
        </div>
        <nav aria-label="Navegación móvil">
          <div className="container">
            <div className="mobile-menu__content">
              <div>
                <span className="exam-kicker">
                  <Icon name="cap" size={22} />
                  Menú
                </span>
                <HeaderLinks key={String(open)} links={mobileLinks} current={current} mobile />
              </div>
              <div className="mobile-menu__landmarks" aria-hidden="true" />
              <div className="mobile-menu__actions" style={{ "--order": mobileLinks.length }}>
                <Action
                  variant="blue"
                  href={teacherLabel ? "/profesores" : signedIn ? "/mi-cuenta" : "/diagnostico"}
                  size="large"
                >
                  {teacherLabel || (signedIn ? "Mi cuenta" : "Probar un test gratis")}
                </Action>
                <div className="flex items-center justify-center gap-4 font-semibold">
                  <Link
                    href={teacherLabel ? "/mi-cuenta" : signedIn ? "/mi-cuenta/progreso" : "/login"}
                    className="inline-flex min-h-11 items-center gap-2"
                  >
                    <Icon name={signedIn ? "chart" : "user"} size={18} />
                    {teacherLabel ? "Mi cuenta" : signedIn ? "Mi progreso" : "Iniciar sesión"}
                  </Link>
                  {!signedIn && (
                    <>
                      <span className="h-4 w-px bg-line" aria-hidden="true" />
                      <Link className="inline-flex min-h-11 items-center" href="/registro">
                        Crear cuenta
                      </Link>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </nav>
      </dialog>
    </header>
  );
}
