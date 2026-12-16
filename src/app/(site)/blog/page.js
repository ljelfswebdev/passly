import { listingMeta } from "@/lib/search";
import { siteFields } from "@/lib/admin/site";
import Icon from "@/components/ui/Icon";
import Link from "@/components/SiteLink";
import { Section, Label, Empty } from "@/components/ui/Shared";
import Filters from "@/components/blog/Filters";
import Card from "@/components/blog/Card";
import { publicPosts } from "@/lib/blog/posts";
import { filteredPosts, pageSize } from "@/lib/blog/shared";
import { requestTime } from "@/lib/clock";

export const dynamic = "force-dynamic";
export async function generateMetadata({ searchParams }) {
  const [settings, posts] = await Promise.all([siteFields(), publicPosts(requestTime())]);
  return listingMeta(
    "/blog",
    settings.listings.blog,
    await searchParams,
    Math.ceil(posts.length / pageSize),
  );
}

export default async function Blog({ searchParams }) {
  const [settings, available, params] = await Promise.all([
    siteFields(),
    publicPosts(requestTime()),
    searchParams,
  ]);
  const copy = settings.listings.blog;
  const filters = filteredPosts(available, params);
  const { q, tema, examen, orden, posts, page, pages, total } = filters;
  const filtered = !!(q || tema || examen || orden !== "recientes");
  const feature = !filtered && page === 1 && posts.length > 1;
  function query(n) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (tema) params.set("tema", tema);
    if (examen) params.set("examen", examen);
    if (orden !== "recientes") params.set("orden", orden);
    if (n > 1) params.set("pagina", String(n));
    return params.size ? "?" + params : "";
  }
  return (
    <Section layout="grid gap-7 md:gap-9">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-3">
          <Label>{copy.label}</Label>
          <h1 className="page-heading">{copy.title}</h1>
        </div>
        <p className="page-intro max-w-[41ch] text-muted">{copy.intro}</p>
      </div>
      <Filters key={query(1)} {...{ q, tema, examen, orden }} />
      {feature && <Card post={posts[0]} featured />}
      <div className="flex flex-wrap items-center justify-between gap-3" id="articulos">
        <h2 className="h3">
          {filtered ? "Resultados" : page === 1 ? "Más artículos" : "Artículos"}
        </h2>
        <div className="flex items-center gap-4">
          <span className="text-sm font-medium text-muted">
            {total} {total === 1 ? "artículo" : "artículos"}
          </span>
          {filtered && (
            <Link className="text-link" href="/blog">
              Quitar filtros
            </Link>
          )}
        </div>
      </div>
      {!total ? (
        <Empty title="No hay artículos que coincidan" href="/blog" cta="Ver todos los artículos">
          Prueba con otra palabra o cambia los filtros.
        </Empty>
      ) : (
        <div className="grid min-w-0 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {posts.slice(feature ? 1 : 0).map((post) => (
            <Card post={post} key={post._id} returnTo={query(page)} heading="h3" />
          ))}
        </div>
      )}
      {pages > 1 && (
        <nav
          aria-label="Paginación del blog"
          className="flex flex-wrap items-center justify-center gap-3"
        >
          {page > 1 && (
            <Link
              className="btn btn-primary-outline btn-small"
              href={"/blog" + query(page - 1) + "#articulos"}
            >
              <Icon name="back" size={17} />
              Anterior
            </Link>
          )}
          <span className="font-semibold">
            {page} de {pages}
          </span>
          {page < pages && (
            <Link
              className="btn btn-primary-outline btn-small"
              href={"/blog" + query(page + 1) + "#articulos"}
            >
              Siguiente
              <Icon name="arrow" size={17} />
            </Link>
          )}
        </nav>
      )}
    </Section>
  );
}
