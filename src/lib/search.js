// Use only published copy in search results. Never use an account, classroom or query text.
export function pageMeta(path, title, description, options = {}) {
  const { image = "/cambridge.webp", index = true, article, absolute = false } = options;
  const images = [image];
  const summary = String(description || title)
    .replace(/\s+/g, " ")
    .trim();
  return {
    title: absolute ? { absolute: title } : title,
    description: summary,
    alternates: { canonical: path },
    ...(index ? {} : { robots: { index: false, follow: true } }),
    openGraph: {
      type: "website",
      siteName: "Passly",
      locale: "es_ES",
      title,
      description: summary,
      url: path,
      images,
      ...article,
    },
    twitter: { card: "summary_large_image", title, description: summary, images },
  };
}

export function listingMeta(path, copy, params = {}, pages = 1) {
  const raw = Number(params.pagina);
  const page = Number.isSafeInteger(raw) && raw > 1 && raw <= pages ? raw : 1;
  const filtered = [
    "q",
    "tema",
    "tipo",
    "ruta",
    "nivel",
    "acceso",
    "estado",
    "destreza",
    "etapa",
    "tiempo",
    "examen",
    "orden",
    "plan",
  ].some((key) => params[key] && !(key === "orden" && params[key] === "recientes"));
  const suffix = !filtered && page > 1 ? "?pagina=" + page : "";
  const label = suffix ? " · " + page : "";
  return pageMeta(path + suffix, copy.title + label, copy.intro, { index: !filtered });
}

export function snippet(label, description) {
  const line = [label, description].filter(Boolean).join(". ").replace(/\s+/g, " ").trim();
  return line.length <= 164 ? line : line.slice(0, 161).replace(/\s+\S*$/, "") + "…";
}

export function absolute(path) {
  return new URL(path, process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").href;
}

export function breadcrumbs(...entries) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [["Passly", "/"], ...entries].map(([name, path], index) => ({
      "@type": "ListItem",
      position: index + 1,
      name,
      item: absolute(path),
    })),
  };
}
