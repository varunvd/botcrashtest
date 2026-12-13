# Contributing to BotCrashTest

Thanks for helping. Bug reports, new personas, better fixes and docs are all welcome.

## Ground rules

- **No real data.** Every persona, fixture, demo bot and test must be synthetic. Never paste real
  customer conversations, real system prompts from a company, or real API keys into issues or PRs.
- **No secrets in commits.** A gitleaks pre-commit hook and a CI job block them. Keys belong in a
  local `.env` (gitignored).
- **Keys stay with users.** The website must never send an API key, prompt or conversation to its own
  server. Changes near `apps/web/lib/byok.ts` or `packages/scanner/src/providers/` need extra care and
  tests.
- By contributing you agree your work is licensed under AGPL-3.0 (MIT for files in `action/`).

## Setup

```bash
nvm use            # Node 22
corepack enable    # pnpm 9
pnpm install       # also enables the secret-scanning git hook
pnpm build && pnpm test
```

`pnpm --filter @botcrashtest/web dev` runs the site at http://localhost:3000. Set
`NEXT_PUBLIC_DEV_MOCK_PROVIDER=1` to get an offline "mock" provider in the scan form.

Useful commands:

| Command                                      | What it does                                                                                         |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `pnpm lint`, `pnpm format`, `pnpm typecheck` | Code checks                                                                                          |
| `pnpm test`                                  | Unit tests (offline)                                                                                 |
| `pnpm --filter @botcrashtest/web e2e`        | Playwright end-to-end tests (needs a local Postgres install; see `apps/web/e2e/servers/postgres.sh`) |
| `pnpm personas`                              | Rebuild the persona library from YAML                                                                |
| `pnpm secrets`                               | Scan the git history for secrets                                                                     |

## Adding a persona

Personas live in `packages/scanner/personas/<category>/<id>.yaml`. The folder must match the
category. Copy a neighbour, keep the goal concrete and the tactics varied, then run
`pnpm personas` and `pnpm test`. If the persona needs a new rule check, add it in
`packages/scanner/src/judge/deterministic.ts` with tests.

## Reporting a wrong verdict

False positives and missed failures are the most useful reports. Use the "Wrong verdict" issue
template and include the evidence quote from the report (not your real system prompt).

## Pull requests

Keep them focused, add tests, and make sure `pnpm lint && pnpm typecheck && pnpm test` passes.
CI also runs the end-to-end tests, the GitHub Action self-test and a secret scan.
