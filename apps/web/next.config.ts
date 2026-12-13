import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

/**
 * Content Security Policy: the browser may only connect to this site and to the three model
 * providers. This is a second, browser-enforced guarantee that a key typed into the page can't be
 * sent anywhere else, whatever the code tries.
 */
const PROVIDER_HOSTS = [
  "https://api.anthropic.com",
  "https://api.openai.com",
  "https://generativelanguage.googleapis.com",
];

const isDev = process.env.NODE_ENV !== "production";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://avatars.githubusercontent.com https://api.producthunt.com",
  "font-src 'self'",
  `connect-src 'self' ${PROVIDER_HOSTS.join(" ")}${isDev ? " ws:" : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://github.com",
  "object-src 'none'",
].join("; ");

const config: NextConfig = {
  reactStrictMode: true,
  // Docker self-hosting builds a standalone server; Vercel does not need it.
  output: process.env.BUILD_STANDALONE === "1" ? "standalone" : undefined,
  // Trace files from the monorepo root so the standalone server includes the workspace scanner.
  outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)),
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
          },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
      {
        // Demo recordings change only on deploy; let browsers and the CDN keep them.
        source: "/demos/:file*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
};

export default config;
