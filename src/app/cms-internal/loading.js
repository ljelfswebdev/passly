import { Section } from "@/components/ui/Shared";
export default function Loading() {
  return (
    <Section>
      <div role="status" className="grid min-h-64 place-items-center gap-4 text-secondary">
        <span className="size-10 animate-spin rounded-full border-4 border-tint border-t-secondary" />
        <span>Cargando…</span>
      </div>
    </Section>
  );
}
