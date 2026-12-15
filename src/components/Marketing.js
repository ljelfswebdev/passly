import Image from "next/image";
import Link from "@/components/SiteLink";
import Icon from "./ui/Icon";
import FaqItem from "./ui/FaqItem";
import { Action, Label, Section } from "./ui/Shared";
import { hasPlus, tierOverride } from "@/lib/billing/access";
import { euros } from "@/lib/billing/money";
export function Comparison({ profiles }) {
  return (
    <div className="exam-grid">
      {profiles.map((r) => (
        <Link key={r.id} href={"/certificados/" + r.id} className="exam-card" data-level={r.level}>
          {r.level && (
            <Image
              alt=""
              src={"/" + r.level.toLowerCase() + ".webp"}
              width={220}
              height={220}
              className="exam-spot"
            />
          )}
          <h3 lang="en">
            {r.level && <strong>{r.level}</strong>}
            {r.level ? r.short.replace(r.level, "").trim() : r.title}
          </h3>
          <span className="exam-go">
            <Icon name="arrow" size={21} />
          </span>
        </Link>
      ))}
    </div>
  );
}
export function Faq({ faq, copy }) {
  return (
    <div className="grid gap-6 md:grid-cols-[.8fr_1.2fr] md:gap-16">
      <div className="flex flex-col items-start gap-4">
        <Label>{copy.faqLabel}</Label>
        <h2>{copy.faqTitle}</h2>
        <Link className="text-link" href="/ayuda">
          {copy.helpCentre}
        </Link>
      </div>
      <div>
        {faq.map(([q, a]) => (
          <FaqItem key={q} question={q}>
            {a}
          </FaqItem>
        ))}
      </div>
    </div>
  );
}
export function Plans({ data, user, compact = false }) {
  const price = euros(data.price.amount);
  const plus = hasPlus(user);
  const managed = tierOverride(user) !== "auto";
  const {
    lessons,
    papers,
    settings: { pricing: c },
  } = data;
  return (
    <div className="mx-auto grid w-full max-w-[960px] gap-6 md:grid-cols-2">
      {[false, true].map((paid) => {
        const ts = lessons.filter((t) => paid || t.access === "free"),
          ps = papers.filter((p) => paid || p.access === "free");
        const Heading = compact ? "h3" : "h2";
        if (paid && !data.salesOpen)
          return (
            <div
              key="soon"
              className="relative isolate grid min-h-72 place-content-center justify-items-center gap-5 overflow-hidden rounded-panel bg-navy p-7 text-center text-white md:p-9"
            >
              <div
                aria-hidden="true"
                className="absolute -top-28 -right-28 -z-10 size-80 rounded-full border-[48px] border-white/5"
              />
              <div
                aria-hidden="true"
                className="absolute -bottom-36 -left-24 -z-10 size-80 rounded-full bg-brand/25"
              />
              <span className="inline-flex items-center gap-2 rounded-full bg-tertiary px-4 py-2 text-sm font-bold text-night">
                <Icon name="clock" size={18} />
                {c.comingSoon}
              </span>
              <Heading className="h2">{c.plusTitle}</Heading>
              <p className="max-w-[32ch] text-cloud">{c.openDetails || c.freeDetails}</p>
            </div>
          );
        return (
          <div
            key={String(paid)}
            className={
              paid
                ? "motion-card grid gap-6 rounded-panel bg-navy p-7 text-white md:p-9"
                : "panel grid gap-6 p-7 md:p-9"
            }
          >
            <Heading className="h4">{paid ? c.plusTitle : c.freeTitle}</Heading>
            <p>
              <strong className="h2">{paid ? price : "0 €"}</strong>
              {paid && " / mes"}
            </p>
            <ul className="grid gap-3">
              {[
                c.lessonCount.replace("{n}", ts.length),
                c.questionCount.replace(
                  "{n}",
                  ts.reduce((n, t) => n + t.count, 0),
                ),
                c.paperCount.replace("{n}", ps.length),
                c.attempts,
                c.progress,
              ].map((v) => (
                <li key={v} className="flex items-center gap-2">
                  <Icon name="check" className={paid ? "text-tertiary" : "text-secondary"} />
                  {v}
                </li>
              ))}
            </ul>
            <p className={"body-small " + (paid ? "text-cloud" : "text-muted")}>
              {paid ? c.plusDetails : c.freeDetails}
            </p>
            <div className="self-end">
              <Action
                variant={paid ? "gold" : "outline"}
                href={
                  !paid
                    ? "/gramatica?acceso=free"
                    : managed || plus
                      ? "/mi-cuenta/suscripcion"
                      : compact
                        ? "/precios"
                        : user
                          ? "/mi-cuenta/suscripcion"
                          : "/registro?next=/mi-cuenta/suscripcion"
                }
              >
                {!paid
                  ? c.freeButton
                  : managed
                    ? "Ver mi acceso"
                    : plus
                      ? "Gestionar suscripción"
                      : compact
                        ? c.plusButton
                        : "Desbloquear todo por " + price + "/mes"}
              </Action>
            </div>
          </div>
        );
      })}
    </div>
  );
}
export function FinalCTA({ copy }) {
  return (
    <Section background="blue" layout="flex flex-wrap items-center justify-between gap-6">
      <h2>{copy.endTitle}</h2>
      <Action variant="gold" href={copy.endLink}>
        {copy.endButton}
      </Action>
    </Section>
  );
}
