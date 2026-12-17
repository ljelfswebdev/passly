import LessonGames from "@/components/juniors/LessonGames";
import { isJunior } from "@/lib/learning/juniors";
import { pageMeta, snippet, breadcrumbs } from "@/lib/search";
import SearchData from "@/components/SearchData";
import Example from "@/components/Example";
import { roundCount, sessionLength } from "@/lib/learning/practice-bank";
import { tilesFor, matchesFormat } from "@/lib/learning/exercises";
import { notFound, redirect } from "next/navigation";
import Link from "@/components/SiteLink";
import { Section, Back, Tag, Action } from "@/components/ui/Shared";
import Icon from "@/components/ui/Icon";
import { session, studyHistory, publicCatalogue } from "@/lib/auth";
import { permitted } from "@/lib/billing/access";
import { revision } from "@/lib/admin/catalogue";
import { Locked } from "@/components/learning/Catalogue";
import Practice from "@/components/learning/Practice";
import { formats } from "@/lib/learning/exercises";
import { score } from "@/lib/learning/constants";
export async function generateMetadata({ params }) {
  const { settings, profiles, lessons } = await publicCatalogue();
  const { id } = await params;
  const t = lessons.find((item) => item.slug === id);
  if (!t) return { robots: { index: false } };
  const level = profiles.find((p) => p.id === t.routes[0])?.level || t.level;
  const prefix = settings.general.search?.exerciseLabel || settings.listings.practice.label;
  const label = [prefix, level].filter(Boolean).join(" ");
  const title = label + " · " + t.title.es;
  const description = snippet(
    t.title.en + " · " + label,
    t.access === "free" ? (await revision(t.hash)).topic.summary : t.title.es,
  );
  return pageMeta("/practicar/" + t.slug, title, description, { index: t.access === "free" });
}
export default async function TopicPractice({ params, searchParams }) {
  const [{ id: slug }, { tipo, nivel, ruta }, { lessons, settings }, { user }, history] =
    await Promise.all([params, searchParams, publicCatalogue(), session(), studyHistory()]);
  const t = lessons.find((t) => t.slug === slug);
  // Keep old attempt bookmarks working alongside the new topic URLs.
  if (!t && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(slug))
    redirect("/intentos/" + encodeURIComponent(slug));
  if (!t) notFound();
  const allowed = permitted(t, user);
  const source = await revision(t.hash);
  const pack = allowed ? source : null;
  const bank = pack ? [...pack.questions, ...(pack.drills || [])] : [];
  const matrix = {};
  for (const type of Object.keys(formats)) {
    for (const stage of ["easy", "medium", "hard"]) {
      const qs = bank.filter((q) => q.stage === stage && matchesFormat(q, type));
      if (!pack?.patterns && qs.length < 7) continue;
      const rows = history.filter(
        (a) =>
          a.topic === t.id &&
          a.stage === stage &&
          a.mode === "focus" &&
          a.format === type &&
          !a.activity &&
          a.revision === t.hash,
      );
      const last = rows.find((a) => a.submitted);
      const draft = rows.find((a) => !a.submitted);
      const used = new Set(rows.flatMap((a) => a.issued || a.results?.map((q) => q.id) || []));
      const remaining = qs.filter((q) => !used.has(q.id)).length;
      const size = pack.patterns ? sessionLength : Math.min(sessionLength, remaining || qs.length);
      const amount = size + " preguntas";
      const replay = pack.patterns ? rows.length >= roundCount(stage) : !remaining;
      matrix[type] ||= {};
      matrix[type][stage] = {
        amount,
        replay,
        last: last ? score(last.score) : null,
        draft: draft ? draft._id : null,
      };
    }
  }
  const example = source.topic.blocks.find((b) => b.kind === "examples")?.rows[0];
  const sample = !allowed &&
    !settings.pricing.comingSoon &&
    example && {
      id: "preview-" + t.id,
      type: "arrange",
      prompt: example.es,
      accepted: [example.en],
      feedback: { es: source.topic.summary || example.es, en: example.en },
      slots: tilesFor(example.en).length,
      tiles: [
        ...tilesFor(example.en).reverse(),
        ...(source.patterns?.[0].forms.slice(1).flatMap(tilesFor).slice(0, 2) || []),
      ],
    };
  return (
    <Section spacing="small" layout="practice-in grid grid-cols-1 gap-5">
      {allowed && <LessonGames pack={source} copy={settings.juniors} />}
      {t.access === "free" && (
        <SearchData
          items={[
            breadcrumbs(
              [settings.listings.practice.title, "/practicar"],
              [t.title.es, "/practicar/" + t.slug],
            ),
          ]}
        />
      )}
      <Back href={t.routes.includes(ruta) ? "/practicar?ruta=" + ruta : "/practicar"}>
        Cambiar de tema
      </Back>
      <div className="panel grid items-center gap-5 p-5 md:grid-cols-[1.4fr_1fr] md:gap-9 md:p-7">
        <div className="grid justify-items-start gap-3">
          <div className="flex flex-wrap gap-2">
            <Tag>
              {t.title.es} · {t.level}
            </Tag>
            {t.access === "plus" && (
              <Tag tone="gold">{isJunior(t.routes[0]) ? "Juniors" : "Plus"}</Tag>
            )}
          </div>
          <h1 className="h2" lang="en">
            {t.title.en}
          </h1>
          {source.topic.summary && <p className="max-w-prose text-muted">{source.topic.summary}</p>}
          {allowed && (
            <Link href={"/gramatica/" + slug} className="text-link inline-flex items-center gap-2">
              <Icon name="book" size={17} />
              Ver explicación completa
            </Link>
          )}
        </div>
        {example && allowed && (
          <div className="grid gap-2 rounded-xl border-l-4 border-tertiary bg-background p-5">
            <span className="text-xs font-extrabold tracking-wider text-secondary uppercase">
              Ejemplo
            </span>
            <strong lang="en" className="text-lg leading-snug">
              {example.en}
            </strong>
            <span className="text-sm text-muted">{example.es}</span>
          </div>
        )}
      </div>
      {!pack ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
          <Locked route={t.routes[0]} title={t.title.en} pricing={settings.pricing} />
          {sample && (
            <Example instructions={settings.instructions} preview={sample} destination="/precios" />
          )}
        </div>
      ) : (
        <>
          {Object.keys(matrix).length > 0 && (
            <Practice
              instructions={settings.instructions}
              key={t.id}
              topic={t.id}
              route={t.routes.includes(ruta) ? ruta : undefined}
              matrix={matrix}
              initial={tipo}
              level={nivel}
            />
          )}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line py-5">
            <div>
              <h2 className="h5">Recorrido completo</h2>
              <p className="mt-1 text-sm text-muted">{settings.listings.grammar.intro}</p>
            </div>
            <Action size="small" href={"/gramatica/" + slug + "#practica"} variant="outline">
              Ver niveles y test final
            </Action>
          </div>
        </>
      )}
    </Section>
  );
}
