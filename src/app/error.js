"use client";
import { Section } from "@/components/ui/Shared";
export default function ErrorPage({ reset }) {
  return (
    <Section layout="grid justify-items-start gap-6">
      <h1>No hemos podido cargar la página</h1>
      <p>
        Revisa tu conexión y vuelve a intentarlo. Si el problema continúa, contacta con el equipo de
        Passly.
      </p>
      <button className="btn btn-primary" onClick={reset}>
        Volver a intentar
      </button>
    </Section>
  );
}
