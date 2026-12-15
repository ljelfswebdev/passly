"use client";

import { useEffect, useRef } from "react";

const cards = ".panel, .motion-card, .blog-card, .campus-stat, .faq-item, .practice-session";
const copy = ".section-label, h2, .body-large, .article-copy > p, .article-copy > ul";

// First-paint entrances are CSS-only. Observe subsequent rows once, without ever
// leaving content hidden if scripts are late, disabled or interrupted.
export default function MotionSection({ children, ...props }) {
  const section = useRef(null);
  useEffect(() => {
    const root = section.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (
      reduced.matches ||
      !window.IntersectionObserver ||
      !root.closest(".site-frame") ||
      root.closest(".banner-preview")
    )
      return;

    const active = new Map();
    const belowFold = new WeakSet();
    const observer = new IntersectionObserver(
      (entries) => {
        let order = 0;
        for (const { target, isIntersecting, boundingClientRect } of entries) {
          if (!isIntersecting) {
            if (boundingClientRect.top > 0) belowFold.add(target);
            else observer.unobserve(target);
            continue;
          }
          observer.unobserve(target);
          // Skip anchor jumps past the start of a block, typing and filter transitions.
          if (
            !belowFold.has(target) ||
            boundingClientRect.top < 0 ||
            target.matches(":focus-within") ||
            target.closest('[aria-busy="true"]') ||
            reduced.matches
          )
            continue;
          const card = target.matches(cards);
          const animation = target.animate(
            [
              {
                opacity: 0.25,
                transform: card ? "translateY(12px) scale(.992)" : "translateY(8px)",
              },
              { opacity: 1, transform: "none" },
            ],
            {
              duration: card ? 340 : 280,
              delay: Math.min(order++, 3) * 26,
              easing: "cubic-bezier(.2,.8,.24,1)",
              fill: "backwards",
            },
          );
          active.set(target, animation);
          animation.onfinish = animation.oncancel = () => active.delete(target);
        }
      },
      { rootMargin: "0px 0px 12px" },
    );

    for (const target of root.querySelectorAll(cards + ", " + copy)) {
      if (target.parentElement.closest(cards + ", .home-banner, [aria-live], .modal")) continue;
      observer.observe(target);
    }
    function finishFocused(event) {
      for (const [el, animation] of active) if (el.contains(event.target)) animation.finish();
    }
    function stop() {
      observer.disconnect();
      for (const animation of active.values()) animation.cancel();
      active.clear();
    }
    reduced.addEventListener("change", stop);
    root.addEventListener("focusin", finishFocused);
    return () => {
      reduced.removeEventListener("change", stop);
      root.removeEventListener("focusin", finishFocused);
      stop();
    };
  }, []);

  return (
    <section ref={section} {...props}>
      {children}
    </section>
  );
}
