import { headers } from "next/headers";
import StyleRegistry from "@/components/ui/StyleRegistry";
import Script from "next/script";
import localFont from "next/font/local";
import "@/styles/globals.css";
import { siteUrl, demo } from "@/lib/auth";
const dm = localFont({
  src: "../fonts/DM-Sans-Variable.woff2",
  display: "swap",
  weight: "100 1000",
  variable: "--font-dm-sans",
});
export const metadata = {
  icons: {
    icon: [
      { url: "/favicon-96.png", sizes: "96x96", type: "image/png" },
      { url: "/favicon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48 96x96 192x192", type: "image/x-icon" },
    ],
    apple: [{ url: "/favicon-192.png", sizes: "192x192", type: "image/png" }],
  },
  verification: process.env.GOOGLE_SITE_VERIFICATION
    ? { google: process.env.GOOGLE_SITE_VERIFICATION }
    : undefined,
  metadataBase: new URL(siteUrl()),
  title: { default: "Passly", template: "%s | Passly" },
  openGraph: { siteName: "Passly", locale: "es_ES" },
};
// Apply the saved choice before the first paint, including hard navigations
// into the practice player. The only input is the local light/dark preference.
const themeScript = `(() => {
  const set = value => document.documentElement.dataset.theme = value === "dark" ? "dark" : "light";
  const allowed = () => document.cookie.split("; ").includes("politest_consent=allow");
  try { if(allowed()) set(localStorage.getItem("politest:theme")); } catch {}
  window.addEventListener("pageshow", event => {
    if (event.persisted) window.location.reload();
  });
  window.addEventListener("storage", event => {
    if (event.key === "politest:theme" && allowed()) set(event.newValue);
  });
})();`;
export default async function Root({ children }) {
  const nonce = (await headers()).get("x-nonce") || undefined;
  return (
    <html
      lang="es-ES"
      className={dm.variable}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        <Script nonce={nonce} id="politest-theme" strategy="beforeInteractive">
          {themeScript}
        </Script>
      </head>
      <body>
        {demo && (
          <div className="bg-tertiary text-night px-5 py-2 text-center text-sm font-bold">
            Demostración local · Los datos se borran al reiniciar. Usa datos ficticios.
          </div>
        )}
        <a
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-100 focus:bg-surface focus:p-4"
          href="#contenido"
        >
          <span className="skip-es">Saltar al contenido</span>
          <span className="skip-en" lang="en">
            Skip to content
          </span>
        </a>
        <StyleRegistry>{children}</StyleRegistry>
      </body>
    </html>
  );
}
