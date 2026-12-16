import { siteUrl } from "@/lib/auth";
import { requiresSiteAccess } from "@/lib/preview-access";
export default function robots() {
  return {
    rules: {
      userAgent: "*",
      disallow: requiresSiteAccess(process.env)
        ? ["/"]
        : [
            "/clase/",
            "/profesores/",
            "/intentos/",
            "/resultados/",
            "/mi-cuenta",
            "/api/",
            "/cms-internal",
          ],
    },
    sitemap: siteUrl() + "/sitemap.xml",
  };
}
