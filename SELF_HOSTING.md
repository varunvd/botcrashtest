# Self-hosting BotCrashTest

You can run your own copy of the website, for example inside a company network. Scans still run in
each visitor's browser with their own API key; your server only stores shared reports.

## Quick start

```bash
git clone https://github.com/varunvd/botcrashtest
cd botcrashtest
docker compose up --build
```

Open http://localhost:3000. That's a working site with the scanner, demo and reports. Sharing and
history stay switched off until you add GitHub sign-in.

## Settings

Put these in a `.env` file next to `docker-compose.yml` (never commit it):

| Variable                               | Needed for                | Notes                                                                                                     |
| -------------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------- |
| `APP_URL`                              | links, previews, sign-in  | Public address, e.g. `https://crashtest.example.com`                                                      |
| `AUTH_SECRET`                          | sign-in                   | 32+ random characters: `openssl rand -base64 32`                                                          |
| `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` | sign-in, sharing, history | A GitHub OAuth app (Settings → Developer settings → OAuth Apps) with callback `APP_URL/api/auth/callback` |
| `NEXT_PUBLIC_CONTACT_URL`              | legal pages               | Where people reach you, e.g. `mailto:privacy@example.com`                                                 |
| `PORT`                                 |                           | Host port (default 3000)                                                                                  |

Rebuild after changing `AUTH_GITHUB_ID` or `NEXT_PUBLIC_CONTACT_URL`
(`docker compose up --build`): the image needs to know whether to show "Sign in". Secrets are read
at runtime and never baked into the image.

The bundled Postgres keeps its data in the `db-data` volume. To use an existing database instead,
set `DATABASE_URL` on the `web` service and remove `db`. Tables are created automatically.

## Without Docker

```bash
corepack enable && pnpm install
pnpm --filter @botcrashtest/scanner build
pnpm --filter @botcrashtest/web build
DATABASE_URL=postgres://… AUTH_SECRET=… pnpm --filter @botcrashtest/web start
```

## Before exposing it publicly

- Put it behind HTTPS (a reverse proxy such as Caddy or nginx). The site sends HSTS headers.
- Update the Privacy and Terms pages (`apps/web/app/privacy`, `apps/web/app/terms`) to name your
  organisation and processors. Under the AGPL, if you change the code and let others use it over a
  network, you must offer them your modified source.
- The Content-Security-Policy only lets browsers talk to your site and the three model providers. If
  you add a provider or a proxy, update `apps/web/next.config.ts`.

## Updating

```bash
git pull && docker compose up --build -d
```
