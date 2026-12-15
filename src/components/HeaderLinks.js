"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "./SiteLink";
import Icon from "./ui/Icon";

export default function HeaderLinks({ links, current, mobile = false }) {
  const prefix = useId();
  const list = useRef(null);
  const hover = useRef(-1);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    if (active < 0) return;
    function outside(event) {
      if (!list.current?.contains(event.target)) setActive(-1);
    }
    function escape(event) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      list.current?.querySelector('[aria-expanded="true"]')?.focus();
      setActive(-1);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [active]);

  return (
    <ul
      ref={list}
      className={mobile ? "mt-3" : "header-items"}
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
        return (
          <li
            className="header-item"
            key={id}
            style={{ "--order": index }}
            onPointerEnter={(event) => {
              if (!mobile && event.pointerType === "mouse" && active !== index) {
                hover.current = toggler ? index : -1;
                setActive(hover.current);
              }
            }}
            onPointerLeave={(event) => {
              if (
                !mobile &&
                event.pointerType === "mouse" &&
                !event.currentTarget.matches(":focus-within")
              )
                setActive(-1);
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
              <Link href={link} aria-current={current(link)} className="header-destination">
                {label}
                {mobile && !toggler && <Icon name="arrow" size={24} />}
              </Link>
              {toggler && (
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={id}
                  aria-label={label}
                  onClick={(event) => {
                    const wasHover = event.detail > 0 && hover.current === index;
                    hover.current = -1;
                    setActive(expanded && !wasHover ? -1 : index);
                  }}
                >
                  <Icon name="down" size={mobile ? 23 : 16} />
                </button>
              )}
            </div>
            {toggler && (
              <div id={id} hidden={!expanded} className="header-submenu">
                {children.map((child, i) => {
                  const level = child.label.match(/^(A2|B1|B2|C1)\s/u)?.[1];
                  return (
                    <Link key={child.link + i} href={child.link} data-level={level}>
                      {level ? (
                        <strong>{level}</strong>
                      ) : (
                        <Icon
                          name={child.link === "/listening" ? "headphones" : "pencil"}
                          size={19}
                        />
                      )}
                      <span>{level ? child.label.slice(3) : child.label}</span>
                      <Icon name="chevron" size={16} />
                    </Link>
                  );
                })}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
