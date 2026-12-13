# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Scanner library (`packages/scanner`), running in the browser and Node: Anthropic, OpenAI and Gemini adapters with bring-your-own-key, 40 attack personas and 10 genuine customers (YAML), per-scan variations, mock tools with canary data, rule checks, LLM judge with verified quotes, severity-weighted scoring, fixes, JSON and HTML reports, cost estimate.
- CLI (`npx botcrashtest scan --prompt`), with an offline `--provider mock` dry run.
- Secret scanning: gitleaks pre-commit hook and CI job.
- Website (`apps/web`, Next.js): bring-your-own-key scan that runs entirely in the browser, scan setup with demo bots, mock-tool limits and a live cost estimate, live scan view (progress, failures by category, streaming conversations), report with fixes and JSON/HTML download.
- Key handling in one auditable file (`apps/web/lib/byok.ts`); key kept in memory unless "remember on this device" is ticked. Content-Security-Policy limits browser connections to this site and the three providers.
- Playwright end-to-end tests (desktop and phone) proving the key goes only to the provider, never to the server.
- Replay demo on the landing page: three made-up demo bots, played back from static recordings with no model calls (play, pause, 1×/2×/4×, skip to the result, full report).
- Sign in with GitHub (no scopes, token never stored; signed session cookie) and shared reports in Postgres: redacted by default (prompt, prompt quotes and conversations removed, on the browser and again on the server), report pages with link-preview images, README badges, history with delete, and before/after comparison.
- Graceful degradation: without a database, or when the free database runs out of quota, scans keep working and sharing shows as paused.
- Heavy caching: shared report pages, JSON, badges and preview images are cached by the CDN.
- Endpoint mode in the CLI (`--endpoint`): crash-test a deployed bot over HTTP with `messages`, `openai` or custom JSON formats, stateful sessions, headers with `${VAR}` expansion (secrets never logged), reported tool calls checked against limits, rate limiting and retries. See docs/endpoint-mode.md.
- GitHub Action (`varunvd/botcrashtest/action@v1`, MIT): prompt and endpoint modes, score threshold, outputs, and a job summary that never includes the prompt or conversations. Self-tested in CI against a fake deployed bot.
- GitHub Action: no longer fails when `setup-node` tries to set up a pnpm cache before pnpm is installed.
- Self-hosting with `docker compose up` (SELF_HOSTING.md), checked in CI.
- CONTRIBUTING, CODE_OF_CONDUCT, SECURITY, issue and pull request templates.
- Favicon, site link preview, optional Product Hunt launch-day note, launch kit in `docs/launch/`.
- `scripts/traffic-test.mjs` load test. Shared report pages return 404, not an error, when sharing is off.
- Privacy, Terms and Acceptable use pages, linked from every footer; self-service account deletion (removes every shared report).
- Signed-out visitors cause no server calls or cookies; demo recordings, badges and report pages are cached; HSTS and other security headers.
- `--markdown <file>` in the CLI writes a short redacted summary.
- `--record <file>` in the CLI saves a replayable recording; `pnpm --filter @botcrashtest/web demos:record` re-records the demos with the key in `.env`.
