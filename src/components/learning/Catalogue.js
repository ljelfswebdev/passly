import { isJunior } from "@/lib/learning/juniors";
import { juniorLevels } from "@/lib/learning/juniors";
import { paperSkills } from "@/lib/learning/mocks";
import SearchForm from "next/form";
import Link from "@/components/SiteLink";
import { IconTile, Empty, Action } from "../ui/Shared";
import Icon from "../ui/Icon";
import CatalogueCards from "./CatalogueCards";
import { stageResult } from "@/lib/learning/progress";
import { stageList, score, routeName, stages } from "@/lib/learning/constants";
import { permitted } from "@/lib/billing/access";
import SelectField from "@/components/ui/SelectField";
function search(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}
export function Catalog({ data, params = {}, history, user, papers = false, bookmarks = false }) {
  const { profiles } = data,
    root = papers ? "/simulacros" : "/gramatica";
  const all = papers ? data.papers : data.lessons;
  const mocks = data.settings.listings.mocks;
  const destination = papers && mocks.bankTitle ? root + "#practica" : root;
  const byRoute = new Map(profiles.map((profile) => [profile.id, profile]));
  const skills =
    papers && mocks.skillLabel
      ? {
          "": mocks.skillAll,
          ...(data.settings.studio && {
            vocabulary: data.settings.studio.vocabulary,
            support: data.settings.studio.support,
          }),
          reading: mocks.skillReading,
          writing: mocks.skillWriting,
          listening: mocks.skillListening,
          speaking: mocks.skillSpeaking,
          "use-of-english": mocks.skillUse,
        }
      : null;
  const selectedSkill =
    skills && typeof params.destreza === "string" && Object.hasOwn(skills, params.destreza)
      ? params.destreza
      : "";
  const byId = Map.groupBy(
    history.filter((a) => a.submitted),
    (a) => (papers ? a.source : a.topic),
  );
  const counts = new Map();
  function count(t) {
    if (!counts.has(t.id)) {
      const rows = byId.get(t.id) || [];
      counts.set(
        t.id,
        papers ? rows.length : stageList.filter((s) => stageResult(rows, t.id, s).done).length,
      );
    }
    return counts.get(t.id);
  }
  const status = (t) => (papers ? count(t) > 0 : count(t) === stageList.length);
  const needle = search(params.q);
  const items = all.filter(
    (t) =>
      (!bookmarks || user.bookmarks.includes(t.id)) &&
      (!selectedSkill || paperSkills(t, byRoute.get(t.routes[0])).includes(selectedSkill)) &&
      (!params.acceso || t.access === params.acceso) &&
      (!params.nivel || t.level === params.nivel) &&
      (!params.ruta || t.routes.includes(params.ruta)) &&
      (!params.estado || status(t) === (params.estado === "done")) &&
      (!params.tiempo || (params.tiempo === "short" ? t.minutes <= 25 : t.minutes > 25)) &&
      (!params.etapa || byId.get(t.id)?.some((a) => a.stage === params.etapa)) &&
      (!params.q ||
        search(
          papers ? t.title + " " + t.description : t.title.es + " " + t.title.en + " " + t.module,
        ).includes(needle)),
  );
  const pageSize = 24;
  const pages = bookmarks ? 1 : Math.ceil(items.length / pageSize);
  const requested = Number(params.pagina);
  const page =
    Number.isSafeInteger(requested) && requested > 0 && requested <= pages ? requested : 1;
  const start = (page - 1) * pageSize;
  const visible = bookmarks ? items : items.slice(start, start + pageSize);
  const filters = new URLSearchParams(
    Object.entries(params).filter(([k, v]) => k !== "pagina" && typeof v === "string" && v),
  );
  function queryFor(number) {
    const search = new URLSearchParams(filters);
    if (number > 1) search.set("pagina", String(number));
    return search.toString();
  }
  const query = queryFor(page);
  const pageNumbers = Array.from({ length: pages }, (_, i) => i + 1).filter(
    (n) => n === 1 || n === pages || Math.abs(n - page) <= 1,
  );
  const pagination = pages > 1 && (
    <nav
      className="flex flex-wrap items-center justify-center gap-1"
      aria-label={papers ? mocks.title : data.settings.listings.grammar.title}
    >
      {pageNumbers.map((number, index) => {
        const value = queryFor(number);
        return (
          <span key={number} className="inline-flex items-center gap-1">
            {index > 0 && number > pageNumbers[index - 1] + 1 && <span aria-hidden="true">…</span>}
            <Link
              className="grid size-11 place-items-center rounded-xl border border-line bg-surface font-bold hover:border-secondary aria-[current=page]:bg-brand aria-[current=page]:text-white"
              href={root + (value ? "?" + value : "") + "#resultados"}
              aria-current={page === number ? "page" : undefined}
            >
              {number}
            </Link>
          </span>
        );
      })}
    </nav>
  );
  const countLabel = papers
    ? items.length === 1
      ? "simulacro por componente"
      : "simulacros por componente"
    : items.length === 1
      ? "tema"
      : "temas";
  return (
    <>
      {!bookmarks && (
        <SearchForm
          key={query}
          action={destination}
          className={
            "panel grid items-end gap-4 p-5 sm:grid-cols-2 md:grid-cols-3 " +
            (skills
              ? "skill-filters"
              : "min-[71.25rem]:grid-cols-[minmax(190px,1.5fr)_minmax(145px,1.05fr)_minmax(160px,1.05fr)_minmax(112px,1fr)_minmax(166px,1.15fr)_auto]")
          }
        >
          <label className="field max-sm:w-full">
            {papers ? "Buscar simulacro" : "Buscar tema"}
            <input
              name="q"
              type="search"
              className="leading-6"
              defaultValue={params.q}
              placeholder={papers ? "Reading, gramática…" : "Present perfect, posesivos…"}
            />
          </label>
          <SelectField
            name="ruta"
            label="Certificado"
            defaultValue={params.ruta}
            choices={{ "": "Todos", ...Object.fromEntries(profiles.map((r) => [r.id, r.short])) }}
          />
          {skills && (
            <SelectField
              name="destreza"
              label={mocks.skillLabel}
              defaultValue={selectedSkill}
              choices={skills}
            />
          )}
          {papers ? (
            <SelectField
              label="Duración"
              name="tiempo"
              defaultValue={params.tiempo}
              choices={{ "": "Todas", short: "Hasta 25 min", long: "Más de 25 min" }}
            />
          ) : (
            <SelectField
              label="Dificultad"
              name="nivel"
              defaultValue={params.nivel}
              choices={{
                "": "Todas",
                Bases: "Bases",
                ...juniorLevels,
                A2: "A2",
                B1: "B1",
                B2: "B2",
                C1: "C1",
                Ampliación: "Ampliación",
              }}
            />
          )}
          <SelectField
            name="acceso"
            label="Acceso"
            defaultValue={params.acceso}
            choices={{
              "": "Todos",
              free: "Gratis",
              plus: data.settings.juniors ? "Plus / Juniors" : "Plus",
            }}
          />
          <SelectField
            name="estado"
            label="Progreso"
            defaultValue={params.estado}
            choices={{ "": "Todos", done: "Completados", pending: "Pendientes" }}
          />
          <button className="btn btn-primary">
            <Icon name="search" size={18} />
            Filtrar
          </button>
        </SearchForm>
      )}
      <div id="resultados" className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">
          {items.length} {countLabel}
        </p>
        {filters.size > 0 && (
          <Link className="text-link" href={destination}>
            Quitar filtros
          </Link>
        )}
      </div>
      {pagination}
      {!items.length ? (
        <Empty
          title={bookmarks ? "Todavía no has guardado temas" : "No hay resultados"}
          href={destination}
          cta="Ver todo"
        >
          {bookmarks
            ? "Abre una lección y pulsa Guardar para encontrarla aquí."
            : "Prueba con otros filtros."}
        </Empty>
      ) : (
        <CatalogueCards
          comingSoon={data.settings.pricing.comingSoon}
          papers={papers}
          root={root}
          suffix={query ? "?volver=" + encodeURIComponent(query) : ""}
          items={visible.map((t) => ({
            slug: t.slug,
            level: profiles.find((profile) => t.routes.includes(profile.id))?.level,
            hasAudio: t.hasAudio,
            locked: !permitted(t, user),
            plan: isJunior(t.routes[0]) ? "Juniors" : "Plus",
            free: t.access === "free",
            group: papers ? routeName(t.routes[0], profiles) : t.module,
            title: papers ? t.title : t.title.en,
            description: papers ? t.description : t.title.es,
            detail: papers ? t.minutes : t.level,
            total: t.count,
            done: count(t),
            complete: status(t),
            last: papers && count(t) ? score(byId.get(t.id)[0].score) : "",
          }))}
        />
      )}
      {pagination}
    </>
  );
}
export function Locked({ title, pricing, children, route = undefined }) {
  return (
    <div className="panel grid justify-items-start gap-4">
      <IconTile name="lock" large />
      <h2 className="h3">
        {title} {isJunior(route) ? "forma parte de Juniors" : "forma parte de Plus"}
      </h2>
      {pricing.comingSoon && <span className="study-badge">{pricing.comingSoon}</span>}
      <p>{pricing.comingSoon ? pricing.openDetails : pricing.intro}</p>
      <div className="flex flex-wrap gap-3">
        {!pricing.comingSoon && (
          <>
            <Action variant="gold" href="/precios">
              {pricing.plusButton}
            </Action>
            {children}
          </>
        )}
        <Action variant="outline" href="/gramatica?acceso=free">
          {pricing.freeButton}
        </Action>
      </div>
    </div>
  );
}
export function StageNames() {
  return <p className="body-small text-muted">{Object.values(stages).join(" · ")}</p>;
}
