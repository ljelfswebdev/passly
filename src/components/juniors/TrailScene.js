import { worldNumber } from "@/lib/learning/adventures";

export function Illustration({ art, children = null, className = "" }) {
  // Keep the whole panel visible. Pins use percentages of that same picture.
  const index = Number(art.scene) - 1;
  const x = (index % 3) * 50;
  const y = Math.floor(index / 3) * 50;
  return (
    <div className={"dino-art " + className}>
      <div
        className="dino-picture"
        role="img"
        aria-label={art.description}
        lang="en"
        style={{ backgroundPosition: x + "% " + y + "%" }}
      />
      {children}
    </div>
  );
}

export function Landscape({ route, children, className = "" }) {
  return (
    <div className={"dino-land " + className} data-world={worldNumber(route)}>
      {children}
    </div>
  );
}
