import Image from "next/image";
import Link from "@/components/SiteLink";
import Icon from "./ui/Icon";
import FaqItem from "./ui/FaqItem";
import { Action, Label, Section } from "./ui/Shared";
import { planComparison } from "@/lib/billing/comparison";
import { membership } from "@/lib/billing/access";
import Dinosaur from "./juniors/Dinosaur";
import { juniorRoutes, isJunior } from "@/lib/learning/juniors";
import PlanRates from "./PlanRates";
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
const countFormat = new Intl.NumberFormat("es-ES", { useGrouping: true });

function PlanTable({ data, plan }) {
  const { pricing, juniors } = data.settings;
  const counts = planComparison(data, plan.id);
  const rows = [
    [pricing.lessonCount, counts.lessons],
    [pricing.questionCount, counts.questions],
    [pricing.paperCount, counts.papers],
  ];
  if (juniors?.exams && counts.exams[1]) rows.push([juniors.exams, counts.exams]);

  return (
    <table className="w-full table-fixed text-left text-sm tabular-nums">
      <thead>
        <tr>
          <td className="w-[44%]" />
          <th scope="col" className="px-1 pb-3 text-center">
            {pricing.freeTitle}
          </th>
          <th scope="col" className="px-1 pb-3 text-center">
            {plan.title}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([template, values]) => (
          <tr
            key={template}
            className={plan.id === "plus" ? "border-t border-white/20" : "border-t border-line"}
          >
            <th scope="row" className="py-3 pr-2 font-normal first-letter:uppercase">
              {template.replace("{n}", "").trim()}
            </th>
            <td className="py-3 text-center">{countFormat.format(values[0])}</td>
            <td className="py-3 text-center font-bold">{countFormat.format(values[1])}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Plans({ data, user, compact = false }) {
  const { pricing: c, juniors } = data.settings;
  const Heading = compact ? "h3" : "h2";
  const plans = [];
  if (juniors) {
    plans.push({
      id: "juniors",
      title: juniors.plan,
      details: juniors.details,
    });
  }
  plans.push({
    id: "plus",
    title: c.plusTitle,
    details: juniors?.standard || c.plusDetails,
  });

  return (
    <div className={"mx-auto grid w-full gap-5 " + (juniors ? "lg:grid-cols-2" : "max-w-2xl")}>
      <article className="panel col-span-full flex flex-wrap items-center justify-between gap-5 p-6">
        <div className="grid gap-2">
          <Heading className="h4">{c.freeTitle} · 0 €</Heading>
          <p className="text-sm">{c.freeDetails}</p>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {[c.attempts, c.progress].map((line) => (
              <li key={line} className="flex gap-2">
                <Icon name="check" className="text-secondary" />
                {line}
              </li>
            ))}
          </ul>
        </div>
        <Action variant="outline" href="/gramatica?acceso=free">
          {c.freeButton}
        </Action>
      </article>
      {plans.map((plan) => {
        const { id, title, details } = plan;
        const target = "/mi-cuenta/suscripcion?plan=" + id;
        const dark = id === "plus";
        const preview = dark ? "/practicar" : "/juniors";
        const subscribe = user ? target : "/registro?next=" + encodeURIComponent(target);
        const button =
          membership(user) === id ? "Gestionar suscripción" : juniors?.select || c.plusButton;
        return (
          <article
            key={id}
            className={
              "grid min-w-0 grid-rows-[auto_auto_1fr_auto_auto] gap-5 rounded-panel p-5 sm:p-7 " +
              (dark ? "bg-navy text-white" : "border border-line bg-tint")
            }
          >
            <Heading className="h4">{title}</Heading>
            <PlanRates data={data} plan={id} dark={dark} />
            <p className="text-sm">{details}</p>
            <PlanTable data={data} plan={plan} />
            <div className="flex flex-wrap items-center justify-between gap-3">
              {!data.salesOpen && <strong>{c.comingSoon}</strong>}
              <Action
                variant={dark ? "gold" : "primary"}
                href={data.salesOpen ? subscribe : preview}
              >
                {data.salesOpen ? button : dark ? c.freeButton : juniors.play}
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
