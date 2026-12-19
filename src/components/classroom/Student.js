"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { clearPrivateState, request } from "@/lib/client";
import Link from "@/components/SiteLink";
import Icon from "../ui/Icon";

export function CodeForm({ copy: c }) {
  const router = useRouter();
  function enter(event) {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get("code");
    if (/^\d{8}$/.test(code)) router.push("/clase/" + code);
  }
  return (
    <form className="grid gap-4" onSubmit={enter}>
      <label className="field">
        {c.code}
        <input
          name="code"
          inputMode="numeric"
          pattern="[0-9]{8}"
          required
          maxLength={8}
          autoComplete="off"
          placeholder="00000000"
          className="tracking-[0.35em] tabular-nums"
        />
      </label>
      <button className="btn btn-primary">
        {c.studentCta}
        <Icon name="arrow" />
      </button>
    </form>
  );
}

export function Join({ code, copy: c, account }) {
  const [recover, setRecover] = useState(false);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const home = "/clase/" + code;
  async function join(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      const result = await request("classroom/" + code, { action: "join", ...values });
      if (result.pin) setPin(result.pin);
      else window.location.replace(home);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (pin)
    return (
      <div className="grid gap-4 text-center">
        <strong>{c.pin}</strong>
        <p className="rounded-xl bg-tint p-4 text-2xl font-bold tracking-widest tabular-nums">
          {pin}
        </p>
        <p>{c.pinHelp}</p>
        <button className="btn btn-primary" onClick={() => window.location.replace(home)}>
          {c.join}
        </button>
      </div>
    );
  return (
    <form className="grid gap-4" method="post" onSubmit={join}>
      <label className="field">
        {c.enterName}
        <input
          autoComplete="off"
          required
          name="name"
          maxLength={50}
          placeholder={c.aliasHint}
          defaultValue={account || ""}
        />
      </label>
      {recover && (
        <label className="field">
          {c.pin}
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            name="pin"
            required
            pattern="[0-9]{8}"
            maxLength={8}
          />
        </label>
      )}
      <p className="text-sm text-muted">
        {c.joinNote}{" "}
        <Link href="/privacidad" className="text-link">
          {c.privacyLink}
        </Link>
      </p>
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
      <button className="btn btn-primary" disabled={busy}>
        {account ? c.accountJoin : recover ? c.join : c.guestJoin}
        <Icon name="arrow" />
      </button>
      {!account && (
        <>
          <p className="text-sm text-muted">{c.guestHelp}</p>
          <button
            type="button"
            className="text-link"
            onClick={() => {
              setRecover(!recover);
              setError("");
            }}
          >
            {recover ? c.newStudent : c.recover}
          </button>
          <Link
            href={"/registro?next=" + encodeURIComponent(home)}
            className="btn btn-primary-outline"
          >
            {c.registerJoin}
          </Link>
          <Link href={"/login?next=" + encodeURIComponent(home)} className="text-link text-center">
            {c.loginJoin}
          </Link>
        </>
      )}
    </form>
  );
}

export function StudentAction({ code, assignment, task, retry = false, children }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  async function run() {
    setBusy(true);
    try {
      const result = await request("classroom/" + code, {
        action: task ? "start" : "leave",
        assignment,
        task,
        retry,
      });
      if (result.id) router.push("/clase/" + code + "/" + result.id);
      else {
        clearPrivateState();
        window.location.replace("/clase");
      }
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-2">
      <button
        className={task ? "btn btn-small btn-primary" : "text-link text-sm"}
        disabled={busy}
        onClick={run}
      >
        {children}
      </button>
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
    </div>
  );
}
