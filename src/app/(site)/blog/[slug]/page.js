import { publicCatalogue } from "@/lib/auth";
import { pageMeta, breadcrumbs, absolute } from "@/lib/search";
import SearchData from "@/components/SearchData";
import { cache } from "react";
import { notFound } from "next/navigation";
import { Section, Back, Action } from "@/components/ui/Shared";
import Card from "@/components/blog/Card";
import Article from "@/components/blog/Article";
import { publicPosts, findPost } from "@/lib/blog/posts";
import { requestTime } from "@/lib/clock";

export const dynamic = "force-dynamic";
const read = cache(async (slug) => {
  const post = await findPost(slug, requestTime());
  if (!post) notFound();
  return post;
});
export async function generateMetadata({ params }) {
  const post = await read((await params).slug);
  return pageMeta("/blog/" + post._id, post.title, post.excerpt, {
    image: post.cover?.url,
    article: {
      type: "article",
      publishedTime: new Date(post.releaseAt).toISOString(),
      modifiedTime: new Date(Math.max(post.updated || 0, post.releaseAt)).toISOString(),
      authors: [post.author],
    },
  });
}
export default async function Post({ params, searchParams }) {
  const [post, query, available] = await Promise.all([
    read((await params).slug),
    searchParams,
    publicPosts(requestTime()),
  ]);
  const { profiles, settings } = await publicCatalogue();
  const exam = profiles.find((p) => p.level?.toLowerCase() === post.exam);
  const path = "/blog/" + post._id;
  const back = new URLSearchParams();
  for (const key of ["q", "tema", "examen", "orden", "pagina"])
    if (typeof query[key] === "string") back.set(key, query[key].slice(0, 100));
  const related = available
    .filter((p) => p._id !== post._id)
    .sort((a, b) => Number(b.category === post.category) - Number(a.category === post.category))
    .slice(0, 3);
  return (
    <>
      <SearchData
        items={[
          breadcrumbs([settings.listings.blog.title, "/blog"], [post.title, path]),
          {
            "@type": "BlogPosting",
            headline: post.title,
            description: post.excerpt,
            author: { "@type": "Organization", name: post.author },
            datePublished: new Date(post.releaseAt).toISOString(),
            dateModified: new Date(Math.max(post.updated || 0, post.releaseAt)).toISOString(),
            ...(post.cover?.url ? { image: [absolute(post.cover.url)] } : {}),
            mainEntityOfPage: absolute(path),
            inLanguage: "es-ES",
            publisher: {
              "@type": "Organization",
              name: "Passly",
              logo: absolute("/favicon-192.png"),
            },
          },
        ]}
      />
      <Section background="white" spacing="small">
        <div className="mx-auto w-full max-w-[840px]">
          <Back href={"/blog" + (back.size ? "?" + back + "#articulos" : "")}>Volver al blog</Back>
        </div>
        <Article post={post} />
        <div className="mx-auto flex w-full max-w-[720px] flex-wrap gap-3 border-t border-line py-7">
          {exam && (
            <Action href={"/certificados/" + exam.id}>
              {settings.general.search?.[post.exam]?.title || exam.title}
            </Action>
          )}
          <Action href="/practicar" variant="gold">
            Practicar inglés
          </Action>
          <Action href="/gramatica" variant="outline" icon="book">
            Ver temario
          </Action>
        </div>
      </Section>
      {related.length > 0 && (
        <Section>
          <h2 className="h3">Sigue leyendo</h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((p) => (
              <Card key={p._id} post={p} heading="h3" />
            ))}
          </div>
        </Section>
      )}
    </>
  );
}
