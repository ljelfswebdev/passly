"use client";
import { useLanguage } from "../ui/Language";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { request } from "@/lib/client";
import Link from "../SiteLink";
import Icon from "../ui/Icon";

export function RefreshRegister({ token, room, assignment }) {
  const router = useRouter();
  useEffect(() => {
    const query = new URLSearchParams();
    if (room) query.set("room", room);
    if (assignment) query.set("assignment", assignment);
    const controller = new AbortController();
    let busy = false;
    const visible = () => !document.hidden && !document.activeElement?.closest("form");
    async function check() {
      if (busy || !visible()) return;
      busy = true;
      try {
        const response = await fetch("/api/classes/progress?" + query, {
          cache: "no-store",
          signal: controller.signal,
        });
        const changed = response.ok
          ? (await response.json()).token !== token
          : [401, 403, 404].includes(response.status);
        if (changed && !controller.signal.aborted && visible()) router.refresh();
      } catch {
        // A transient network failure can wait for the next poll.
      } finally {
        busy = false;
      }
    }
    const timer = setInterval(check, 15000);
    document.addEventListener("visibilitychange", check);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router, token, room, assignment]);
  return null;
}

export function CopyLink({ url, copy: c }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt(c.copyLink, url);
    }
  }
  return (
    <button onClick={copy} className="btn btn-tertiary btn-small">
      <Icon name={copied ? "check" : "pages"} size={16} />
      {copied ? c.copied : c.copyLink}
    </button>
  );
}

export function Print({ label }) {
  return (
    <button
      type="button"
      className="btn btn-primary-outline btn-small print:hidden"
      onClick={() => window.print()}
    >
      {label}
    </button>
  );
}

export function Command({ endpoint, values, confirmText, children, plain = false }) {
  const router = useRouter();
  const { t } = useLanguage();
  const [busy, start] = useTransition();
  const [error, fail] = useState("");
  function go() {
    if (confirmText && !window.confirm(confirmText)) return;
    start(async () => {
      fail("");
      try {
        const data = await request("classes/" + endpoint, values);
        if (data.id) router.push("/profesores/" + values.room + "?tarea=" + data.id);
        else router.refresh();
      } catch (e) {
        fail(t(e.message));
      }
    });
  }
  return (
    <div className="grid gap-1 print:hidden">
      <button
        type="button"
        onClick={go}
        disabled={busy}
        className={plain ? "text-sm font-bold text-error" : "btn btn-small btn-primary-outline"}
      >
        {children}
      </button>
      {error && (
        <p className="text-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function NameForm({ copy: c, room, assignment, initial = "" }) {
  const router = useRouter();
  const [error, fail] = useState("");
  const { t } = useLanguage();
  const [busy, start] = useTransition();
  function submit(event) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get("name");
    start(async () => {
      try {
        const endpoint = assignment ? "assignment" : room ? "copy" : "create";
        const result = await request("classes/" + endpoint, {
          name,
          room,
          assignment,
          action: "duplicate",
        });
        const next = assignment
          ? room + "?tarea=" + result.id
          : result.id + (room ? "" : "?nueva=1");
        router.push("/profesores/" + next);
      } catch (e) {
        fail(t(e.message));
      }
    });
  }
  return (
    <form className="flex flex-wrap items-end gap-3" onSubmit={submit}>
      <label className="field min-w-0 grow">
        {assignment ? c.assignmentName : c.roomName}
        <input name="name" required maxLength={80} defaultValue={initial} />
      </label>
      <button disabled={busy} className="btn btn-primary">
        <Icon name="plus" size={18} />
        {room ? c.duplicate : c.newClass}
      </button>
      {!assignment && (
        <p className="w-full text-sm text-muted">
          {c.classPrivacy}{" "}
          <Link href="/privacidad" className="text-link">
            {c.privacyLink}
          </Link>
        </p>
      )}
      {error && (
        <p className="w-full text-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function Grade({ room, work, version, question, previous, copy: c }) {
  const router = useRouter();
  const [error, fail] = useState("");
  const { t } = useLanguage();
  const [busy, start] = useTransition();
  function grade(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    start(async () => {
      try {
        await request("classes/grade", {
          room,
          work,
          version,
          question,
          correct: form.get("grade") === "yes",
          comment: form.get("comment"),
        });
        router.refresh();
      } catch (e) {
        fail(t(e.message));
      }
    });
  }
  return (
    <form onSubmit={grade} className="grid gap-3 rounded-xl bg-tint p-4 print:hidden">
      <label className="field">
        {c.comment}
        <textarea name="comment" defaultValue={previous?.comment} maxLength={1500} />
      </label>
      <div className="flex flex-wrap items-center gap-4">
        {[true, false].map((correct) => (
          <label className="flex items-center gap-2" key={String(correct)}>
            <input
              type="radio"
              name="grade"
              value={correct ? "yes" : "no"}
              required
              defaultChecked={previous?.correct === correct}
            />
            {correct ? c.correct : c.incorrect}
          </label>
        ))}
        <button className="btn btn-primary btn-small" disabled={busy}>
          {c.save}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
    </form>
  );
}
