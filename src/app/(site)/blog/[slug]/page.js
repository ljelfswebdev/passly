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
  return {
    title: post.title,
    description: post.excerpt,
    alternates: { canonical: "/blog/" + post._id },
    openGraph: {
      type: "article",
      title: post.title,
      description: post.excerpt,
      publishedTime: new Date(post.releaseAt).toISOString(),
      authors: [post.author],
      ...(post.cover ? { images: [post.cover.url] } : {}),
    },
  };
}
export default async function Post({ params, searchParams }) {
  const [post, query, available] = await Promise.all([
    read((await params).slug),
    searchParams,
    publicPosts(requestTime()),
  ]);
  const back = new URLSearchParams();
  for (const key of ["q", "tema", "examen", "orden", "pagina"])
    if (typeof query[key] === "string") back.set(key, query[key].slice(0, 100));
  const related = available
    .filter((p) => p._id !== post._id)
    .sort((a, b) => Number(b.category === post.category) - Number(a.category === post.category))
    .slice(0, 3);
  return (
    <>
      <Section background="white" spacing="small">
        <div className="mx-auto w-full max-w-[840px]">
          <Back href={"/blog" + (back.size ? "?" + back + "#articulos" : "")}>Volver al blog</Back>
        </div>
        <Article post={post} />
        <div className="mx-auto flex w-full max-w-[720px] flex-wrap gap-3 border-t border-line py-7">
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
