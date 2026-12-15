import Cover from "./Cover";
import { categories, certificates, articleDate, minutes } from "@/lib/blog/shared";

export function Meta({ post }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-muted">
      {post.releaseAt && (
        <>
          <time dateTime={new Date(post.releaseAt).toISOString()}>
            {articleDate(post.releaseAt)}
          </time>
          <span aria-hidden="true">·</span>
        </>
      )}
      <span>{minutes(post.body)} min de lectura</span>
    </div>
  );
}

function inline(text) {
  return text
    .split(/(\*\*[^*]+\*\*)/g)
    .map((piece, i) => (i % 2 ? <strong key={i}>{piece.slice(2, -2)}</strong> : piece));
}
export function ArticleBody({ body, preview }) {
  const Subheading = preview ? "h3" : "h2";
  // A small, plain text format shared by the public article and the CMS preview.
  const blocks = [];
  for (const line of body.split(/\r?\n/)) {
    const s = line.trim();
    if (!s) continue;
    if (s.startsWith("- ")) {
      if (!blocks.at(-1)?.items) blocks.push({ items: [] });
      blocks.at(-1).items.push(s.slice(2));
    } else if (s.startsWith("## ")) blocks.push({ heading: s.slice(3) });
    else blocks.push({ text: s });
  }
  return (
    <div className="article-copy">
      {blocks.map((b, i) =>
        b.items ? (
          <ul key={i}>
            {b.items.map((v, j) => (
              <li key={j}>{inline(v)}</li>
            ))}
          </ul>
        ) : b.heading ? (
          <Subheading className="h3" key={i}>
            {b.heading}
          </Subheading>
        ) : (
          <p key={i}>{inline(b.text)}</p>
        ),
      )}
    </div>
  );
}
export default function Article({ post, preview = false }) {
  const Title = preview ? "h2" : "h1";
  return (
    <article className="mx-auto grid w-full min-w-0 max-w-[840px] gap-6" lang="es">
      <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-secondary">
        <span>{categories[post.category]}</span>
        <span aria-hidden="true">/</span>
        <span>{certificates[post.exam]}</span>
      </div>
      <Title className="page-heading h1">{post.title}</Title>
      <p className="body-large text-muted">{post.excerpt}</p>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        <strong>{post.author}</strong>
        <Meta post={post} />
      </div>
      <div className="aspect-[5/3] overflow-hidden rounded-2xl">
        <Cover post={post} lead />
      </div>
      <ArticleBody body={post.body} preview={preview} />
    </article>
  );
}
