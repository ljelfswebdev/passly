"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { request } from "@/lib/client";
import SelectField from "@/components/ui/SelectField";
import Icon from "../ui/Icon";
export function Begin({ data, children = "Empezar", gold = false, small = false, label }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function begin() {
    setBusy(true);
    setError("");
    try {
      const a = await request("attempts", data);
      router.push((a.submitted ? "/resultados/" : "/intentos/") + a.id);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-2">
      <button
        type="button"
        disabled={busy}
        aria-label={label}
        aria-busy={busy}
        className={"btn " + (gold ? "btn-tertiary" : "btn-primary") + (small ? " btn-small" : "")}
        onClick={begin}
      >
        {busy ? "Preparando…" : children}
        <Icon name="arrow" size={19} />
      </button>
      {error && (
        <p role="alert" className="body-small max-w-md text-error">
          {error}
        </p>
      )}
    </div>
  );
}
export function SaveTopic({ id, initial }) {
  const [saved, set] = useState(initial),
    [error, fail] = useState("");
  return (
    <div>
      <button
        className="btn btn-primary-outline btn-small"
        aria-pressed={saved}
        onClick={async () => {
          try {
            set((await request("auth/bookmark", { id })).saved);
          } catch (e) {
            fail(e.message);
          }
        }}
      >
        <Icon name="bookmark" filled={saved} />
        {saved ? "Guardado" : "Guardar"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function Diagnostic({ profiles, initial, date, level, general, startTest }) {
  const [route, choose] = useState(initial || "unknown");
  const selected = profiles.find((profile) => profile.id === route);
  return (
    <div className="panel grid gap-4">
      <SelectField
        label={level || "¿Qué certificado te interesa?"}
        value={route}
        onChange={choose}
        choices={{
          unknown: general,
          ...Object.fromEntries(profiles.map((profile) => [profile.id, profile.short])),
        }}
      />
      <Begin data={{ mode: "diagnostic", route, date }} gold>
        {startTest}
      </Begin>
      {selected && <p className="body-small text-muted">{selected.description}</p>}
    </div>
  );
}
export function PaperStart({ slug, minutes, timedByDefault = false, audioClock = undefined }) {
  const [timed, set] = useState(timedByDefault);
  return (
    <div className="grid gap-5">
      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
        <input type="checkbox" checked={timed} onChange={(e) => set(e.target.checked)} />
        Usar cronómetro de {minutes} min
      </label>
      <p className="body-small text-muted">
        {timed && audioClock && <strong>{audioClock} </strong>}
        {timed
          ? "El reloj no se detiene al salir. Se entregarán las respuestas guardadas cuando termine el tiempo."
          : "Sin límite de tiempo. Puedes salir y continuar más tarde."}
      </p>
      <Begin data={{ mode: "paper", slug, timed }} gold>
        Empezar simulacro
      </Begin>
    </div>
  );
}
