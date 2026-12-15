"use client";

import { lazy, startTransition, useEffect, useRef, useState, Suspense } from "react";

const Example = lazy(() => import("./Example"));

// The demonstration is several sections below the banner. Keep the printed
// question in place while the interactive controls load as the user approaches.
export default function HomeExample({ demos, instructions, children }) {
  const root = useRef(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const load = () => startTransition(() => setReady(true));
    if (!window.IntersectionObserver) {
      const frame = requestAnimationFrame(load);
      return () => cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        load();
      },
      { rootMargin: "640px 0px" },
    );
    observer.observe(root.current);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={root} className="min-w-0">
      <Suspense fallback={children}>
        {ready ? <Example demos={demos} instructions={instructions} /> : children}
      </Suspense>
    </div>
  );
}
