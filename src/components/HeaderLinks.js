"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import Link from "./SiteLink";
import Icon from "./ui/Icon";

const icons = {
  "/profesores": "cap",
  "/clase": "user",
  "/listening": "headphones",
  "/simulacros": "paper",
  "/requisitos": "list",
  "/gramatica": "book",
};

function ChildLink({ item, current }) {
  const level = item.label.match(/^(A2|B1|B2|C1)\s/u)?.[1];
  return (
    <Link href={item.link} data-level={level} aria-current={current(item.link)}>
      {level ? <strong>{level}</strong> : <Icon name={icons[item.link] || "pencil"} size={20} />}
      <span>{level ? item.label.slice(3) : item.label}</span>
      <Icon name="chevron" size={16} />
    </Link>
  );
}

export default function HeaderLinks({ links, current }) {
  const prefix = useId();
  const list = useRef(null);
  const hover = useRef(-1);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    if (active < 0) return;
    function dismiss() {
      hover.current = -1;
      setActive(-1);
    }
    function outside(event) {
      if (!list.current?.contains(event.target)) dismiss();
    }
    function escape(event) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      list.current?.querySelector('[aria-expanded="true"]')?.focus();
      dismiss();
    }
    const desktop = window.matchMedia("(min-width: 52rem)");
    desktop.addEventListener("change", dismiss);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      desktop.removeEventListener("change", dismiss);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [active]);

  return (
    <ul
      ref={list}
      className="header-items"
      onClick={(event) => {
        if (event.target.closest("a")) setActive(-1);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setActive(-1);
      }}
    >
      {links.map(({ link, label, children }, index) => {
        const id = prefix + "-" + index;
        const expanded = active === index;
        const toggler = children?.length > 0;
        // When the destination is already in the dropdown, use the whole label as the trigger.
        const buttonOnly = children?.some((item) => item.link === link);
        return (
          <li
            className="header-item"
            key={id}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse" && active !== index) {
                hover.current = toggler ? index : -1;
                setActive(hover.current);
              }
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === "mouse" && !event.currentTarget.matches(":focus-within")) {
                hover.current = -1;
                setActive(-1);
              }
            }}
            onKeyDown={(event) => {
              if (!toggler || !["ArrowDown", "ArrowUp"].includes(event.key)) return;
              event.preventDefault();
              setActive(index);
              const items = Array.from(event.currentTarget.querySelectorAll(".header-submenu a"));
              const offset = items.indexOf(event.target);
              const next =
                event.key === "ArrowDown"
                  ? (offset + 1) % items.length
                  : offset <= 0
                    ? items.length - 1
                    : offset - 1;
              requestAnimationFrame(() => items[next]?.focus());
            }}
          >
            <div className="header-parent">
              {!buttonOnly && (
                <Link href={link} aria-current={current(link)} className="header-destination">
                  {label}
                </Link>
              )}
              {toggler && (
                <button
                  type="button"
                  className={buttonOnly ? "header-trigger" : undefined}
                  data-current={
                    buttonOnly && children.some((child) => current(child.link)) ? true : undefined
                  }
                  aria-expanded={expanded}
                  aria-controls={id}
                  aria-label={label}
                  onClick={(event) => {
                    const wasHover = event.detail > 0 && hover.current === index;
                    hover.current = -1;
                    setActive(expanded && !wasHover ? -1 : index);
                  }}
                >
                  {buttonOnly && label}
                  <Icon name="down" size={16} />
                </button>
              )}
            </div>
            {toggler && (
              <div id={id} hidden={!expanded} className="header-submenu">
                {children.map((child, i) => (
                  <ChildLink key={child.link + i} item={child} current={current} />
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function MobileLinks({ links, current, backLabel, allLabel, children }) {
  const prefix = useId();
  const nav = useRef(null);
  const trigger = useRef(null);
  const [active, setActive] = useState(-1);

  function enter(event, index) {
    trigger.current = event.currentTarget;
    const bounds = nav.current.getBoundingClientRect();
    const arrow = trigger.current.querySelector("svg").getBoundingClientRect();
    const x = ((arrow.left + arrow.width / 2 - bounds.left) / bounds.width) * 100;
    const y = ((arrow.top + arrow.height / 2 - bounds.top) / bounds.height) * 100;
    const panel = document.getElementById(trigger.current.getAttribute("aria-controls"));
    panel.style.setProperty("--reveal-origin", x + "% " + y + "%");
    setActive(index);
  }

  useLayoutEffect(() => {
    if (active < 0) {
      trigger.current?.focus({ preventScroll: true });
      return;
    }
    const panel = nav.current.querySelector('[data-active="true"]');
    panel.scrollTop = 0;
    panel.querySelector("button").focus({ preventScroll: true });
    const dialog = nav.current.closest("dialog");
    function back(event) {
      event.preventDefault();
      setActive(-1);
    }
    dialog.addEventListener("cancel", back);
    return () => dialog.removeEventListener("cancel", back);
  }, [active]);

  return (
    <nav ref={nav} aria-label="Navegación móvil">
      <div className="mobile-menu__panel" inert={active >= 0}>
        <div className="container">
          <div className="mobile-menu__content">
            <div>
              <span className="exam-kicker">
                <Icon name="cap" size={22} />
                Menú
              </span>
              <ul className="mt-3">
                {links.map((item, index) => (
                  <li key={index} style={{ "--order": index }}>
                    {item.children?.length ? (
                      <button
                        type="button"
                        className="header-destination"
                        aria-controls={prefix + index}
                        aria-expanded={active === index}
                        data-current={
                          current(item.link) ||
                          item.children.some((child) => current(child.link)) ||
                          undefined
                        }
                        onClick={(event) => enter(event, index)}
                      >
                        {item.label}
                        <Icon name="chevron" size={20} />
                      </button>
                    ) : (
                      <Link
                        href={item.link}
                        aria-current={current(item.link)}
                        className="header-destination"
                      >
                        {item.label}
                        <Icon name="arrow" size={20} />
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            <div className="mobile-menu__landmarks" aria-hidden="true" />
            {children}
          </div>
        </div>
      </div>
      {links.map((item, index) => {
        if (!item.children?.length) return null;
        const id = prefix + index;
        const entries = item.children.some((child) => child.link === item.link)
          ? item.children
          : [...item.children, { link: item.link, label: allLabel || item.label }];
        return (
          <div
            key={id}
            id={id}
            className="mobile-menu__panel mobile-menu__detail"
            data-active={active === index}
            inert={active !== index}
          >
            <div className="container">
              <button type="button" onClick={() => setActive(-1)} className="mobile-menu__back">
                <Icon name="back" size={20} />
                {backLabel || "Menú"}
              </button>
              <h2 className="h3" id={id + "-title"}>
                {item.label}
              </h2>
              <ul className="header-submenu" aria-labelledby={id + "-title"}>
                {entries.map((child, i) => (
                  <li key={child.link + i}>
                    <ChildLink item={child} current={current} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        );
      })}
    </nav>
  );
}
