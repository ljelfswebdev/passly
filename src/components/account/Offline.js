"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { request } from "@/lib/client";
import { worksheet } from "@/lib/learning/worksheet";
import SelectField from "../ui/SelectField";

export default function Offline({ choices, copy }) {
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const router = useRouter();

  async function download(event) {
    event.preventDefault();
    const topic = new FormData(event.currentTarget).get("topic");
    setBusy(true);
    fail("");
    try {
      const attempt = await request("attempts", { mode: "offline", topic });
      const file = new Blob([worksheet(attempt, copy)], { type: "text/html;charset=utf-8" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = "Passly-" + attempt.id.slice(0, 8) + ".html";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    } catch (e) {
      fail(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function upload(event) {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get("answers");
    fail("");
    if (!file?.size || file.size > 4096) return fail(copy.offlineInvalid);
    setBusy(true);
    try {
      const { id, version, answers } = JSON.parse(await file.text());
      const saved = await request("progress/offline", { id, version, answers });
      router.push("/resultados/" + saved.id);
    } catch (e) {
      fail(e.status ? e.message : copy.offlineInvalid);
      setBusy(false);
    }
  }

  return (
    <details className="panel p-5">
      <summary className="h5 cursor-pointer">{copy.offline}</summary>
      <p className="my-4 text-muted">{copy.offlineSteps}</p>
      <div className="grid gap-6 md:grid-cols-2">
        {Object.keys(choices).length > 0 && (
          <form onSubmit={download} className="grid min-w-0 content-between gap-3">
            <SelectField name="topic" label={copy.topicChoice} choices={choices} />
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {copy.worksheet}
            </button>
          </form>
        )}
        <form onSubmit={upload} className="grid min-w-0 content-between gap-3">
          <label className="field">
            {copy.uploadAnswers}
            <input
              name="answers"
              type="file"
              required
              accept=".json,application/json"
              aria-label="JSON"
            />
          </label>
          <button type="submit" className="btn btn-primary-outline" disabled={busy}>
            {copy.uploadAnswers}
          </button>
        </form>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-error">
          {error}
        </p>
      )}
    </details>
  );
}
