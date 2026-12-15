import Image from "next/image";
import Link from "@/components/SiteLink";
import { Action } from "./ui/Shared";
import Icon from "./ui/Icon";
import { safeNext } from "@/lib/learning/constants";

export default function HomeBanner({ banner: b, member, person, next, resume, preview = false }) {
  const tokens = { nombre: person, tema: next.title, siguiente: next.text };
  const text = (s) => s.replace(/\{(nombre|tema|siguiente)\}/g, (_, key) => tokens[key] || "");
  const url = (s) => (s === "{siguiente}" ? next.href : safeNext(s, "/"));
  const Heading = preview ? "h2" : "h1";
  const benefits = b.benefits
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  return (
    <section className={"exam-hero " + (preview ? "home-preview" : "")}>
      <div className="container">
        <div className="exam-art">
          <Image
            src={b.cover?.url || "/cambridge.webp"}
            alt=""
            fill
            fetchPriority={preview ? "auto" : "high"}
            loading={preview ? "lazy" : "eager"}
            sizes="(max-width: 760px) 100vw, 56vw"
            quality={85}
            style={{
              "--banner-position": b.position === "auto" ? undefined : b.position,
              "--banner-mobile": b.mobilePosition === "auto" ? undefined : b.mobilePosition,
            }}
            className="banner-photo object-cover"
          />
        </div>
        <div className={"exam-copy " + (member ? "exam-member" : "")}>
          {b.eyebrow && (
            <p className="exam-kicker">
              <Icon name="cap" size={22} />
              {text(b.eyebrow)}
            </p>
          )}
          <Heading>
            {text(b.heading)}{" "}
            {b.highlight && (
              <span>
                {text(b.highlight)}
                {!member && (
                  <svg viewBox="0 0 360 19" preserveAspectRatio="none" aria-hidden="true">
                    <path
                      d="M2 16Q122 -11 354 8Q364 10 357 12Q140 6 6 19Z"
                      fill="var(--color-tertiary)"
                    />
                  </svg>
                )}
              </span>
            )}
            {b.ending && <span>{text(b.ending)}</span>}
          </Heading>
          <p className="exam-intro">{text(b.intro)}</p>
          <div className="flex flex-wrap gap-3">
            <Action href={url(b.primaryLink)} size="large">
              {text(b.primary)}
            </Action>
            {b.secondary && (
              <Action href={url(b.secondaryLink)} variant="outline" icon={null} size="large">
                <Icon name={member ? "chart" : "headphones"} size={21} />
                {text(b.secondary)}
              </Action>
            )}
          </div>
          {!!benefits.length && (
            <div className="exam-benefits">
              {benefits.map((s, i) => (
                <span key={i}>
                  <Icon name="check" size={17} />
                  {text(s)}
                </span>
              ))}
            </div>
          )}
          {!member && resume && b.resume && (
            <Link href={next.href} className="mt-4 block font-bold underline underline-offset-4">
              {b.resume} · {next.title}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
