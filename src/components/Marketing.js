import Image from "next/image";
import Link from "@/components/SiteLink";
import Icon from "./ui/Icon";
import FaqItem from "./ui/FaqItem";
import { Action, Label, Section } from "./ui/Shared";
import { membership } from "@/lib/billing/access";
import Dinosaur from "./juniors/Dinosaur";
import { juniorRoutes, isJunior } from "@/lib/learning/juniors";
import { euros } from "@/lib/billing/money";
export function Comparison({ profiles }) {
  return (
    <div className="exam-grid">
      {profiles.map((r) => (
        <Link
          key={r.id}
          href={isJunior(r.id) ? "/juniors?ruta=" + r.id : "/certificados/" + r.id}
          className="exam-card"
          data-level={r.level}
        >
          {isJunior(r.id) ? (
            <span className="exam-spot">
              <Dinosaur variant={juniorRoutes.indexOf(r.id)} />
            </span>
          ) : (
            r.level && (
              <Image
                alt=""
                src={"/" + r.level.toLowerCase() + ".webp"}
                width={220}
                height={220}
                className="exam-spot"
              />
            )
          )}
          <h3 lang="en">
            {r.level && <strong>{r.level}</strong>}
            {isJunior(r.id) ? null : r.level ? r.short.replace(r.level, "").trim() : r.title}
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
  const { pricing: c, juniors } = data.settings;
  const Heading = compact ? "h3" : "h2";
  const plans = [
    { id: "free", title: c.freeTitle, details: c.freeDetails, amount: 0 },
    ...(juniors
      ? [
          {
            id: "juniors",
            title: juniors.plan,
            details: juniors.details,
            amount: data.price.juniors,
          },
        ]
      : []),
    {
      id: "plus",
      title: c.plusTitle,
      details: juniors?.standard || c.plusDetails,
      amount: data.price.amount,
    },
  ];
  return (
    <div
      className={
        "mx-auto grid w-full gap-5 " + (juniors ? "lg:grid-cols-3" : "max-w-[960px] md:grid-cols-2")
      }
    >
      {plans.map(({ id, title, details, amount }) => {
        const free = id === "free";
        const included = (t) =>
          free ? t.access === "free" : isJunior(t.routes[0]) === (id === "juniors");
        const lessons = data.lessons.filter(included);
        const papers = data.papers.filter(included);
        const target = "/mi-cuenta/suscripcion?plan=" + id;
        const dark = id === "plus";
        return (
          <article
            key={id}
            className={
              "grid grid-rows-[auto_auto_auto_1fr_auto] gap-5 rounded-panel p-6 " +
              (dark ? "bg-navy text-white" : free ? "panel" : "border border-line bg-tint")
            }
          >
            <Heading className="h4">{title}</Heading>
            <p>
              <strong className="h2">{free ? "0 €" : euros(amount)}</strong>
              {!free && " / mes"}
            </p>
            <p className="text-sm">{details}</p>
            <ul className="grid content-start gap-3">
              {[
                c.lessonCount.replace("{n}", lessons.length),
                c.questionCount.replace(
                  "{n}",
                  lessons.reduce((sum, t) => sum + t.count, 0),
                ),
                c.paperCount.replace("{n}", papers.length),
                c.attempts,
                c.progress,
              ].map((line) => (
                <li key={line} className="flex gap-2">
                  <Icon name="check" className={dark ? "text-tertiary" : "text-secondary"} />
                  {line}
                </li>
              ))}
            </ul>
            <div className="grid justify-items-start gap-3">
              {!free && !data.salesOpen && <strong>{c.comingSoon}</strong>}
              <Action
                variant={dark ? "gold" : free ? "outline" : "primary"}
                href={
                  free
                    ? "/gramatica?acceso=free"
                    : !data.salesOpen
                      ? id === "juniors"
                        ? "/juniors"
                        : "/practicar"
                      : user
                        ? target
                        : "/registro?next=" + encodeURIComponent(target)
                }
              >
                {free
                  ? c.freeButton
                  : !data.salesOpen
                    ? id === "juniors"
                      ? juniors.play
                      : c.freeButton
                    : membership(user) === id
                      ? "Gestionar suscripción"
                      : juniors?.select || c.plusButton}
              </Action>
            </div>
          </article>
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
