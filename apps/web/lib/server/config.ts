import "server-only";

/** Server-side settings, all from the environment. Nothing here is ever sent to the browser. */
export const serverConfig = {
  databaseUrl: process.env.DATABASE_URL || "",
  authSecret: process.env.AUTH_SECRET || "",
  githubId: process.env.AUTH_GITHUB_ID || "",
  githubSecret: process.env.AUTH_GITHUB_SECRET || "",
  appUrl: (process.env.APP_URL || "").replace(/\/$/, ""),
};

export const authConfigured = () =>
  Boolean(serverConfig.authSecret.length >= 32 && serverConfig.githubId && serverConfig.githubSecret);
export const dbConfigured = () => Boolean(serverConfig.databaseUrl);

/**
 * GitHub endpoints. Tests point these at a local mock server; that override is honoured only for
 * localhost addresses, so it can never redirect sign-in somewhere else in production.
 */
export function githubUrls() {
  const test = process.env.GITHUB_TEST_BASE_URL;
  if (test) {
    const u = new URL(test);
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1") {
      const base = test.replace(/\/$/, "");
      return {
        authorize: `${base}/login/oauth/authorize`,
        token: `${base}/login/oauth/access_token`,
        user: `${base}/user`,
      };
    }
  }
  return {
    authorize: "https://github.com/login/oauth/authorize",
    token: "https://github.com/login/oauth/access_token",
    user: "https://api.github.com/user",
  };
}

/** The site's public origin: APP_URL when set, else the request's own origin. */
export function appOrigin(req: Request): string {
  return serverConfig.appUrl ? new URL(serverConfig.appUrl).origin : new URL(req.url).origin;
}

/** Blocks cross-site form posts and fetches to state-changing endpoints. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  return origin === appOrigin(req) || origin === new URL(req.url).origin;
}
