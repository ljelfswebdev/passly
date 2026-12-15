import { publicCatalogue } from "@/lib/auth";
import { Section, Head, Action } from "@/components/ui/Shared";
import Example from "@/components/Example";
import { formats } from "@/lib/learning/exercises";

export async function generateMetadata() {
  const copy = (await publicCatalogue()).settings.guide;
  return {
    title: copy.title,
    description: copy.intro,
    alternates: { canonical: "/como-practicar" },
  };
}
export default async function HowTo({ searchParams }) {
  const { tipo, tema, nivel } = await searchParams;
  const {
    lessons,
    settings: { guide: c, instructions, demos },
  } = await publicCatalogue();
  const t = tema && lessons.find((t) => t.id === tema);
  const suffix = t ? "&tema=" + t.id + "&nivel=" + encodeURIComponent(nivel || "easy") : "";
  const current = Object.hasOwn(formats, tipo) ? tipo : "arrange";
  const destination =
    "/practicar" +
    (t ? "/" + t.slug : "") +
    "?tipo=" +
    current +
    (t ? "&nivel=" + encodeURIComponent(nivel || "easy") : "");
  return (
    <Section layout="grid grid-cols-1 gap-7">
      <Head label={c.label} title={c.title}>
        {c.intro}
      </Head>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="grid gap-5">
          <nav className="grid grid-cols-2 gap-2" aria-label="Tipos de ejercicio">
            {Object.entries(formats).map(([id, label]) => (
              <a
                key={id}
                href={"/como-practicar?tipo=" + id + suffix + "#ejemplo"}
                aria-current={id === current ? "page" : undefined}
                className="grid min-h-14 items-center rounded-xl border border-line bg-surface p-3 text-sm font-bold transition hover:border-secondary aria-[current]:border-secondary aria-[current]:bg-brand aria-[current]:text-white sm:px-5 sm:text-base"
              >
                {label}
              </a>
            ))}
          </nav>
          <div id="ejemplo" className="grid scroll-mt-24 justify-items-start gap-3">
            <h2 className="h3">{formats[current]}</h2>
            <p className="max-w-prose text-muted">{instructions[current]}</p>
            <Action href={destination} size="small">
              Practicar este ejercicio
            </Action>
          </div>
        </div>
        <Example
          instructions={instructions}
          demos={demos}
          key={current}
          type={current}
          destination={destination}
        />
      </div>
      <div className="grid gap-5 border-t border-line pt-7 md:grid-cols-2">
        <div className="panel grid content-start gap-3">
          <h2 className="h4">{c.rulesTitle}</h2>
          {c.rules.map((r, i) => (
            <p key={i}>{r}</p>
          ))}
        </div>
        <div className="panel grid content-start gap-3">
          <h2 className="h4">{c.otherTitle}</h2>
          {Object.entries({
            match: "Asociación",
            order: "Orden por escrito",
            writing: "Expresión escrita",
            speaking: "Expresión oral",
          }).map(([id, label]) => (
            <p key={id}>
              <b>{label}. </b>
              {instructions[id]}
            </p>
          ))}
          <p>{c.notice}</p>
        </div>
      </div>
    </Section>
  );
}
