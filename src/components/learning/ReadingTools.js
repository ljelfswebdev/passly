"use client";
import { useRef, useState } from "react";

export default function ReadingTools({ passage, group, prompt, copy: c }) {
  const region = useRef(null);
  const [pages, change] = useState(new Map());
  const page = pages.get(passage) || { marks: [], notes: "" };
  function save(patch) {
    change(new Map(pages).set(passage, { ...page, ...patch }));
  }
  function highlight() {
    const selection = window.getSelection();
    if (!selection?.rangeCount || selection.isCollapsed) return;
    const range = selection.getRangeAt(0);
    if (!region.current.contains(range.commonAncestorContainer)) return;
    const prefix = range.cloneRange();
    prefix.selectNodeContents(region.current);
    prefix.setEnd(range.startContainer, range.startOffset);
    const start = prefix.toString().length;
    save({ marks: [...page.marks, [start, start + range.toString().length]] });
    selection.removeAllRanges();
  }
  const marks = [...page.marks];
  const marker = prompt.match(/^\[\d+\]/)?.[0];
  if (marker && passage.includes(marker)) {
    const start = passage.indexOf(marker);
    marks.push([start, start + marker.length]);
  }
  const edges = [...new Set([0, ...marks.flat(), passage.length])].sort((a, b) => a - b);
  return (
    <div className="grid gap-2">
      <div
        ref={region}
        lang="en"
        role="region"
        aria-label={group}
        tabIndex={passage.length > 600 ? 0 : undefined}
        className="max-h-[42svh] overflow-y-auto rounded-xl bg-background p-5 leading-7 whitespace-pre-line"
      >
        {edges.slice(0, -1).map((start, i) => {
          const part = passage.slice(start, edges[i + 1]);
          return marks.some(([a, b]) => a <= start && start < b) ? (
            <mark key={start} className="rounded bg-tertiary/30 text-primary">
              {part}
            </mark>
          ) : (
            part
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-5 text-sm">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={highlight}
          className="text-link min-h-11"
        >
          {c.highlight}
        </button>
        {page.marks.length > 0 && (
          <button type="button" className="text-link min-h-11" onClick={() => save({ marks: [] })}>
            {c.clear}
          </button>
        )}
      </div>
      <details>
        <summary className="cursor-pointer text-sm font-semibold">{c.notes}</summary>
        <textarea
          aria-label={c.notes}
          maxLength={1500}
          value={page.notes}
          className="mt-2 min-h-24 w-full rounded-lg border border-line p-3"
          onChange={(e) => save({ notes: e.target.value })}
        />
      </details>
    </div>
  );
}
