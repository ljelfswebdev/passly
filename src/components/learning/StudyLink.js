import Link from "@/components/SiteLink";
import Icon from "@/components/ui/Icon";

// A preview has no anchor, href or navigation handler, even for keyboard users.
export default function StudyLink({
  href,
  comingSoon,
  compact = false,
  children,
  className,
  ...props
}) {
  if (!comingSoon)
    return (
      <Link href={href} className={className} {...props}>
        {children}
      </Link>
    );
  return (
    <div
      {...props}
      className={className + (compact ? " study-preview study-row" : " study-preview study-card")}
      role="link"
      aria-disabled="true"
    >
      {children}
      <span className="study-overlay">
        <span className="study-badge">
          <Icon name="lock" size={15} />
          {comingSoon}
        </span>
      </span>
    </div>
  );
}
