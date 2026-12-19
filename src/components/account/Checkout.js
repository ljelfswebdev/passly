"use client";

import { useState } from "react";
import { request } from "@/lib/client";
import { termLabel } from "@/lib/billing/terms";
import { euros } from "@/lib/billing/money";

export default function Checkout({ initial, copy }) {
  const [code, setCode] = useState("");
  const [quote, setQuote] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const entered = code.trim().toUpperCase();
  const applied = quote.code || "";
  const changed = entered !== applied;

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (changed) {
        setQuote(await request("billing/quote", { code: entered }));
      } else {
        const result = await request("billing/checkout", { ...quote, code: applied });
        window.location.assign(result.url);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="grid gap-4" onSubmit={submit}>
      <label className="field">
        {copy.discountLabel}
        <input
          name="code"
          value={code}
          maxLength={32}
          autoComplete="off"
          disabled={busy}
          className="uppercase"
          onChange={(event) => {
            setCode(event.target.value);
            setQuote(initial);
            setError("");
          }}
        />
      </label>
      <p role="status" className="flex flex-wrap items-center gap-3">
        {applied && (
          <>
            <span className="font-bold text-success">
              {applied} · {copy.discountApplied}
            </span>
            <s>{euros(initial.amount)}</s>
          </>
        )}
        <strong>
          {euros(quote.amount)} · {termLabel(copy)}
        </strong>
      </p>
      {error && (
        <p className="text-error" role="alert">
          {error}
        </p>
      )}
      <button className="btn btn-tertiary" disabled={busy}>
        {changed
          ? copy.applyCode
          : copy.checkoutButton + " · " + euros(quote.amount) + " · " + termLabel(copy)}
      </button>
    </form>
  );
}
