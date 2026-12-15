import Link from "@/components/SiteLink";
import { categories, certificates } from "@/lib/blog/shared";
import { Meta } from "./Article";
import Cover from "./Cover";
import Icon from "../ui/Icon";

export default function Card({ post, featured = false, returnTo = "", heading = "h2" }) {
  const Heading = heading;
  return (
    <article className={featured ? "blog-card blog-card--featured" : "blog-card"}>
      <Link href={"/blog/" + post._id + returnTo} aria-label={post.title}>
        <div className="blog-card__art">
          <Cover post={post} lead={featured} />
        </div>
        <div className="blog-card__copy">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold text-secondary">
            <span>{categories[post.category]}</span>
            <span className="text-muted" aria-hidden="true">
              /
            </span>
            <span className="text-muted">{certificates[post.exam]}</span>
          </div>
          <Heading className={featured ? "h2" : "h4"}>{post.title}</Heading>
          <p className="text-muted">{post.excerpt}</p>
          <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-4">
            <Meta post={post} />
            <span className="blog-card__arrow">
              <Icon name="arrow" size={20} />
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}
