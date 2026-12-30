import { netlifyContext, productionDeployment } from "./src/lib/deployment.js";
import { requiresSiteAccess } from "./src/lib/preview-access.js";
import { connections } from "./src/lib/marketing/connections.js";

if (productionDeployment()) {
  console.info("Passly marketing configuration", connections());
}

const isDevelopment = process.env.NODE_ENV !== "production";
const securityHeaders = [
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
  },
  ...(isDevelopment
    ? []
    : [
        {
          key: "Strict-Transport-Security",
          value: "max-age=31536000; includeSubDomains",
        },
      ]),
];

const nextConfig = {
  env: { PASSLY_NETLIFY_CONTEXT: netlifyContext() },
  poweredByHeader: false,
  devIndicators: false,
  // Include CMS titles, descriptions and canonical links in the initial document head.
  htmlLimitedBots: /.*/,
  // Keep the main study routes compiled while moving between lessons in development.
  onDemandEntries: { maxInactiveAge: 30 * 60 * 1000, pagesBufferLength: 32 },
  serverExternalPackages: ["stripe", "@napi-rs/canvas", "@ffmpeg-installer/ffmpeg"],
  outputFileTracingIncludes: {
    "/*": ["./node_modules/stripe/**/*"],
    "/api/marketing/reels/*": [
      "./node_modules/@ffmpeg-installer/*/ffmpeg",
      "./node_modules/@ffmpeg-installer/*/package.json",
      "./node_modules/@napi-rs/canvas-*/**/*.node",
      "./src/fonts/DM-Sans-*.ttf",
    ],
  },
  // Local previews are sometimes opened via 127.0.0.1 or the machine's LAN
  // address. Allow those origins so Next's client bundle can hydrate forms.
  allowedDevOrigins: ["127.0.0.1", "192.168.*.*"],
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  images: {
    // Next's optimizer fetches local originals without browser authorization.
    unoptimized: requiresSiteAccess(process.env),
    formats: ["image/avif", "image/webp"],
    deviceSizes: [640, 750, 828, 1080, 1200, 1280, 1440, 1920, 2048, 3840],
    imageSizes: [32, 48, 64, 96, 128, 256, 320, 384, 480],
    localPatterns: [{ pathname: "**", search: "" }],
    qualities: [35, 45, 60, 75, 85],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
    ],
  },
};

export default nextConfig;
