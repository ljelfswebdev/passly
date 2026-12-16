import { trialSettings } from "@/lib/trial";
import { publicPosts } from "@/lib/blog/posts";
import { requestTime } from "@/lib/clock";
import { siteUrl, publicCatalogue } from "@/lib/auth";
export const dynamic = "force-dynamic";
export default async function sitemap() {
  const { profiles, lessons, papers, settings } = await publicCatalogue();
  return [
    "",
    "/blog",
    ...(await publicPosts(requestTime())).map((post) => "/blog/" + post._id),
    ...(settings.listings.listening ? ["/listening"] : []),
    "/requisitos",
    ...(settings.classroom ? ["/profesores", "/clase"] : []),
    "/gramatica",
    "/practicar",
    ...lessons.filter((t) => t.access === "free").map((t) => "/practicar/" + t.slug),
    "/como-practicar",
    "/simulacros",
    "/diagnostico",
    "/preguntas-frecuentes",
    "/precios",
    "/ayuda",
    ...(settings.forms && !(await trialSettings()).limited ? ["/contacto"] : []),
    ...profiles.map((r) => "/certificados/" + r.id),
    ...lessons.filter((t) => t.access === "free").map((t) => "/gramatica/" + t.slug),
    ...papers.filter((t) => t.access === "free").map((t) => "/simulacros/" + t.slug),
  ].map((path) => ({ url: siteUrl() + path }));
}
