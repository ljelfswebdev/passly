import { Section, Brand, Action } from "@/components/ui/Shared";
export default function Missing() {
  return (
    <main id="contenido">
      <Section layout="grid justify-items-start gap-6">
        <Brand />
        <h1>Esta página no está disponible</h1>
        <p>Comprueba la dirección o vuelve al temario.</p>
        <Action href="/gramatica">Ver gramática</Action>
      </Section>
    </main>
  );
}
