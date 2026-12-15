"use client";
import { useId, useState } from "react";
export default function FaqItem({ question, children }) {
  const id = useId(),
    [open, setOpen] = useState(false);
  return (
    <div className="faq-item" data-open={open}>
      <button type="button" aria-controls={id} aria-expanded={open} onClick={() => setOpen(!open)}>
        {question}
        <span className="faq-indicator" aria-hidden="true" />
      </button>
      <div id={id} className="faq-answer" inert={!open} aria-hidden={!open}>
        <div>
          <div className="text-block">{children}</div>
        </div>
      </div>
    </div>
  );
}
