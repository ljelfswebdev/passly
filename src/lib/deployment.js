// Netlify exposes CONTEXT during the build. Next inlines the non-secret
// deployment context, so the proxy and server functions see the same value.
export function netlifyContext(env = process.env) {
  if (env === process.env && process.env.PASSLY_NETLIFY_CONTEXT) {
    return process.env.PASSLY_NETLIFY_CONTEXT;
  }
  if (env.NETLIFY === "true") return env.CONTEXT || "preview";
  return env.SITE_ID && env.SITE_NAME ? "preview" : "";
}

export function productionDeployment(env = process.env) {
  const context = netlifyContext(env);
  return context ? context === "production" : env.VERCEL_ENV === "production";
}

export function hosted(env = process.env) {
  return Boolean(netlifyContext(env) || env.VERCEL_ENV);
}

export function providerDomain(hostname) {
  return hostname.endsWith(".netlify.app") || hostname.endsWith(".vercel.app");
}
