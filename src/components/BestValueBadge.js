import Icon from "./ui/Icon";

export default function BestValueBadge({ label }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-amber-300 px-2 py-1 text-xs font-bold text-night">
      <Icon name="star" size={13} className="shrink-0" filled />
      <span className="min-w-0 wrap-anywhere">{label}</span>
    </span>
  );
}
