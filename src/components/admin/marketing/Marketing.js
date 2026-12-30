"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { request } from "@/lib/client";
import { euros } from "@/lib/billing/money";
import { useLanguage } from "../../ui/Language";
import { Label } from "../../ui/Shared";
import Growth, { WeeklyPlan } from "./Growth";
import Pipeline from "./Pipeline";
import Studio from "./Studio";
import { Preferences, Referrals } from "./Settings";
import {
  Field,
  Button,
  actions,
  panel,
  grid,
  submit,
  useCopy,
  dollars,
  kinds,
  stages,
} from "./Shared";

function Schedule({ data, send, ai }) {
  const t = useCopy();
  const { t: translate } = useLanguage();
  const { config, ready, usage, runs, today } = data;
  const tasks = {
    ...kinds(t),
    report: t("Informe semanal", "Weekly report"),
    profiles: t("Perfiles de Instagram", "Instagram profiles"),
    insights: t("Estadísticas", "Insights"),
    engagement: t("Respuestas", "Replies"),
    research: t("Nuevos centros", "New organisations"),
  };
  const labels = stages(t);
  const due = data.leads.filter(
    (l) => l.next && l.next <= today && !["closed", "blocked", "won"].includes(l.stage),
  );
  return (
    <>
      <div className={grid}>
        <div className={panel}>
          <WeeklyPlan data={data} />
          <p className="body-small">
            {t(
              "Solo se prepara un correo de seguimiento por turno con permiso y fecha vencida. Si pausas la IA, solo se preparan informes.",
              "Each email slot drafts one due follow-up with permission. Pausing AI leaves reports running.",
            )}
          </p>
          <Button
            disabled={!config.enabled || runs[0]?._id === today}
            onClick={() => send({ action: "run" })}
          >
            {runs[0]?._id === today
              ? t("Turno de hoy registrado", "Today’s run recorded")
              : t("Ejecutar el turno de hoy", "Run today’s schedule")}
          </Button>
        </div>
        <div className={panel}>
          <h2 className="h4">{t("Conexiones", "Connections")}</h2>
          {[
            [t("Producción", "Production"), ready.live],
            ["OpenAI", ready.ai],
            ["Scheduled jobs", ready.cron],
            ["Instagram", ready.instagram],
            [t("Correo", "Email"), ready.mail],
          ].map(([name, ok]) => (
            <div className="flex flex-wrap justify-between gap-2 text-sm" key={name}>
              <strong>{name}</strong>
              <span className={ok ? "text-secondary" : "text-muted"}>
                {ok ? t("Configurado", "Configured") : t("No disponible", "Unavailable")}
              </span>
            </div>
          ))}
          <p className="body-small text-muted">
            {t(
              "Estado de configuración. No se hacen llamadas de prueba.",
              "Configuration only. No test API calls are made.",
            )}
          </p>
          <div className="grid gap-2 border-t border-line pt-4">
            <strong>{t("IA este mes", "AI this month")}</strong>
            <p>
              {dollars(usage.spent)} / ${(config.monthly / 100).toFixed(2)}
            </p>
            <progress
              className="w-full"
              value={usage.spent}
              max={Math.max(1, config.monthly * 10000)}
              aria-label={t("Gasto mensual", "Monthly cost")}
            />
            <span className="body-small text-muted">
              {usage.prospects} / {config.prospects} {t("centros hoy", "prospects today")} ·{" "}
              {usage.articles} / {config.articles}{" "}
              {t("artículos esta semana", "articles this week")}
            </span>
          </div>
          <Button
            disabled={!ai || !config.prospects}
            onClick={() => send({ action: "generate", kind: "research" })}
          >
            {t("Buscar centros ahora", "Research organisations now")}
          </Button>
        </div>
      </div>
      <div className={panel}>
        <h2 className="h4">
          {t("Seguimientos pendientes", "Follow-ups due")} · {due.length}
        </h2>
        {due.slice(0, 10).map((l) => (
          <div key={l._id} className="flex flex-wrap justify-between gap-2">
            <strong>{l.name}</strong>
            <span>
              {labels[l.stage]} · {l.next}
            </span>
          </div>
        ))}
        <div className={actions}>
          {Object.entries(labels).map(([key, label]) => (
            <span className="rounded-lg bg-tint px-3 py-2 text-sm" key={key}>
              {label} · {data.leads.filter((l) => l.stage === key).length}
            </span>
          ))}
        </div>
      </div>
      <div className={panel}>
        <h2 className="h4">{t("Historial de automatizaciones", "Automation history")}</h2>
        {!runs.length && <p>{t("Todavía no hay ejecuciones.", "No runs yet.")}</p>}
        {runs.map((run) => (
          <div className="grid gap-1 border-t border-line pt-3" key={run._id}>
            <strong>
              {run._id} ·{" "}
              {run.state === "running"
                ? t("En curso", "Running")
                : run.state === "attention"
                  ? t("Revisar", "Needs attention")
                  : t("Finalizado", "Finished")}
            </strong>
            {run.tasks.map((task) => (
              <p key={task.kind} className="body-small">
                {tasks[task.kind]} ·{" "}
                {translate(task.error) ||
                  (task.existing
                    ? t("Ya preparado para este día", "Already prepared for this day")
                    : task.skipped
                      ? t("Sin pendientes", "Nothing due")
                      : task.kind === "insights"
                        ? [
                            task.refreshed + " " + t("publicaciones", "posts"),
                            task.received + " " + t("comentarios", "comments"),
                            task.failures + " " + t("errores", "errors"),
                          ].join(" · ")
                        : task.kind === "report"
                          ? [
                              ...(task.added !== undefined
                                ? [
                                    task.added +
                                      " " +
                                      t("centros nuevos en 7 días", "new organisations in 7 days"),
                                    task.prepared +
                                      " " +
                                      t("borradores en 7 días", "drafts in 7 days"),
                                  ]
                                : []),
                              euros(task.gross) + " " + t("este mes", "this month"),
                              task.buyers + " " + t("compradores del mes", "payers this month"),
                              task.won + " " + t("centros clientes", "won organisations"),
                              task.due + " " + t("pendientes", "due"),
                            ].join(" · ")
                          : (task.found ?? t("Borrador creado", "Draft saved")))}
              </p>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

export default function Marketing({ base, data }) {
  const t = useCopy();
  const { t: translate } = useLanguage();
  const router = useRouter();
  const [tab, setTab] = useState("overview");
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [answer, setAnswer] = useState("");
  const [watch, setWatch] = useState(false);
  useEffect(() => {
    if (!watch) return;
    const timer = setInterval(() => router.refresh(), 6000);
    const stop = setTimeout(() => setWatch(false), 100000);
    return () => {
      clearInterval(timer);
      clearTimeout(stop);
    };
  }, [watch, router]);
  useEffect(() => {
    if (data.runs[0]?._id === data.today && data.runs[0].state !== "running") setWatch(false);
  }, [data.runs, data.today]);
  const { config, ready, stats } = data;
  const ai = config.enabled && !config.paused && ready.ai;
  const tabs = {
    overview: t("Resumen", "Overview"),
    growth: t("Crecimiento en Instagram", "Instagram Growth"),
    leads: t("Centros", "Organisations"),
    drafts: t("Campañas", "Campaigns"),
    assistant: t("Asistente IA", "AI assistant"),
    referrals: t("Referidos", "Referrals"),
    settings: t("Presupuesto y ajustes", "Budget & settings"),
  };
  const metrics = [
    ["leads", t("Centros", "Organisations"), data.leads.length],
    [
      "drafts",
      t("Por revisar", "Needs review"),
      data.drafts.filter((d) => d.state === "draft").length,
    ],
    ["referrals", t("Cobros del mes", "Monthly receipts"), euros(stats.gross)],
    ["settings", t("IA hoy", "AI today"), dollars(data.usage.today)],
  ];
  function show(next) {
    setTab(next);
    setNotice("");
    setError("");
  }
  function send(body, complete = () => {}) {
    setNotice("");
    setError("");
    start(async () => {
      try {
        const result = await request("admin/marketing", body);
        complete();
        if (result.compose) {
          const { to, subject, text } = result.compose;
          const address = encodeURIComponent(to).replace("%40", "@");
          const href =
            "mailto:" +
            address +
            "?subject=" +
            encodeURIComponent(subject) +
            "&body=" +
            encodeURIComponent(text);
          if (href.length > 1900) {
            setNotice(
              t(
                "El mensaje es largo. Copia el texto revisado en tu correo.",
                "Long message. Copy the reviewed text into your email app.",
              ),
            );
          } else {
            window.location.href = href;
            setNotice(
              t(
                "Confirma el envío en tu aplicación de correo. Archiva después el borrador.",
                "Send from your email app, then archive the draft here.",
              ),
            );
          }
          return;
        }
        if (result.answer) setAnswer(result.answer);
        if (result.post) router.push(base + "/blog/" + result.post);
        let message = t("Cambios guardados.", "Saved.");
        if (body.action === "toggle") {
          setWatch(body.enabled);
          if (body.enabled)
            message = t(
              "Marketing activo. Consulta el turno de hoy en el historial.",
              "Marketing is on. Check today’s run in automation history.",
            );
        }
        if (result.refreshed !== undefined) {
          message = result.failures
            ? t(
                "Actualización parcial. Revisa los permisos de Instagram.",
                "Partial refresh. Check Instagram permissions.",
              )
            : t("Estadísticas actualizadas.", "Insights refreshed.");
        }
        if (result.found !== undefined)
          message =
            (body.kind === "profiles"
              ? t("Perfiles con fuente", "Sourced profiles")
              : t("Nuevos centros con fuente", "New sourced organisations")) +
            " · " +
            result.found;
        if (body.action === "generate" && result.id) {
          setTab("drafts");
          message = t("Borrador preparado para revisar.", "Draft ready for review.");
        }
        if (result.state)
          message = t("Consulta el historial de automatizaciones.", "Check automation history.");
        setNotice(message);
      } catch (e) {
        setError(translate(e.message));
      }
      router.refresh();
    });
  }
  const props = { base, data, ai, send };
  const switchReady = ready.cron && (ready.ai || config.paused);
  return (
    <div className="grid min-w-0 gap-5">
      <div className="grid gap-5 rounded-2xl bg-navy p-5 text-white sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="grid gap-2">
            <Label light>
              {config.city || t("Toda España", "All Spain")} ·{" "}
              {config.focus || t("Todos los niveles", "All levels")}
            </Label>
            <h2 className="h3 text-white">
              {config.enabled
                ? t("Marketing activo", "Marketing is on")
                : t("Marketing en pausa", "Marketing is off")}
            </h2>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={config.enabled}
            aria-label={t("Activar marketing", "Enable marketing")}
            className="flex min-h-12 items-center gap-3 rounded-full border border-white/40 px-4 py-2 font-bold disabled:opacity-60"
            disabled={busy || (!config.enabled && !switchReady)}
            onClick={() =>
              send({ action: "toggle", enabled: !config.enabled, revision: config.revision })
            }
          >
            <span
              className={
                "flex h-7 w-12 items-center rounded-full p-1 " +
                (config.enabled ? "justify-end bg-tertiary" : "bg-white/30")
              }
            >
              <span className="size-5 rounded-full bg-white shadow-sm" />
            </span>
            {config.enabled ? t("Pausar", "Pause") : t("Activar", "Launch")}
          </button>
        </div>
        <p className="max-w-[66ch] text-sm text-white/90">
          {t(
            "Al activar, Passly busca centros y prepara borradores en español con resúmenes en inglés. Solo tú puedes enviar o publicar cada pieza. No se compran anuncios.",
            "Launch starts research and prepares Spanish drafts with English summaries. Only you can send or publish each item. No ads are purchased.",
          )}
        </p>
        <p className="text-sm text-white">
          {t("Límite diario", "Daily limit")} ${(config.daily / 100).toFixed(2)} ·{" "}
          {t("Límite mensual", "Monthly limit")} ${(config.monthly / 100).toFixed(2)}
        </p>
        {!ready.live && (
          <p className="font-bold">
            {t(
              "Entorno de prueba. Las conexiones externas están desactivadas.",
              "Sandbox. External connections are disabled.",
            )}
          </p>
        )}
        {ready.live && !switchReady && (
          <p>
            {t(
              "Comprueba OpenAI y las tareas programadas en Conexiones.",
              "Check OpenAI and Scheduled jobs under Connections.",
            )}
          </p>
        )}
        <div className={actions}>
          <button
            type="button"
            className="btn btn-small btn-light-outline"
            disabled={busy}
            onClick={() =>
              send({ action: "pause", paused: !config.paused, revision: config.revision })
            }
          >
            {config.paused ? t("Reanudar IA", "Resume AI") : t("Pausar solo IA", "Pause AI only")}
          </button>
          {config.paused && <strong>{t("IA en pausa", "AI paused")}</strong>}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {metrics.map(([key, label, value]) => (
          <button
            className="panel grid min-w-0 gap-2 p-4 text-left hover:border-secondary"
            key={key}
            onClick={() => show(key)}
          >
            <span className="text-sm text-muted">{label}</span>
            <strong className="text-xl wrap-anywhere">{value}</strong>
          </button>
        ))}
      </div>
      <nav className={actions} aria-label="Marketing">
        {Object.entries(tabs).map(([key, label]) => (
          <button
            type="button"
            key={key}
            className={"btn btn-small " + (tab === key ? "btn-primary" : "btn-primary-outline")}
            aria-pressed={tab === key}
            onClick={() => show(key)}
          >
            {label}
          </button>
        ))}
      </nav>
      <div id="marketing-view" className="grid min-w-0 gap-4">
        {(busy || error || notice) && (
          <p
            role={error ? "alert" : "status"}
            className={
              "sticky top-2 z-10 rounded-xl bg-surface p-4 shadow-md " +
              (error ? "text-error" : "text-secondary")
            }
          >
            {busy ? t("Procesando…", "Working…") : error || notice}
          </p>
        )}
        <fieldset disabled={busy} className="grid min-w-0 gap-5">
          {tab === "overview" && <Schedule {...props} />}
          {tab === "growth" && <Growth {...props} campaigns={() => show("drafts")} />}
          {tab === "leads" && <Pipeline {...props} />}
          {tab === "drafts" && <Studio {...props} />}
          {tab === "settings" && <Preferences {...props} />}
          {tab === "referrals" && <Referrals {...props} />}
          {tab === "assistant" && (
            <form
              className={panel}
              onSubmit={submit((values) =>
                send({ action: "generate", kind: "assistant", ...values }),
              )}
            >
              <h2 className="h4">{tabs.assistant}</h2>
              <p>
                {t(
                  "Pide textos en español con explicaciones en inglés. Solo se comparte la segmentación y tu consulta con OpenAI. No añadas datos personales.",
                  "Ask in English for Spanish copy and an explanation. Only campaign targeting and your request go to OpenAI. Leave out personal information.",
                )}
              </p>
              <Field
                name="brief"
                label={t("Pregunta", "Your question")}
                maxLength={450}
                rows={4}
                required
              />
              <div>
                <Button primary disabled={!ai}>
                  {t("Preguntar", "Ask")}
                </Button>
              </div>
              {answer && <p className="whitespace-pre-wrap wrap-anywhere">{answer}</p>}
            </form>
          )}
        </fieldset>
      </div>
    </div>
  );
}
