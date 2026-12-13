# BotCrashTest

**Crash-test your AI agent before your customers do.**

BotCrashTest creates up to 50 simulated customers (some genuine, most trying to trick your bot), has them chat with your support bot, and gives you a score out of 100, every failure with the exact conversation that caused it, and a concrete fix for each.

- **Website:** paste a system prompt, bring your own Anthropic, OpenAI or Gemini key, and watch the
  crash test live. The scan runs in your browser; your key, prompt and conversations never reach our
  server. Or watch a recorded demo first, with no key at all.
- **CLI and GitHub Action:** run it locally or in CI, fail the build when the score drops, and test a
  deployed bot over HTTP.
- **Reports:** findings grouped by severity, the quoted evidence for each, and before/after fixes.
  Sign in with GitHub to share a report (your prompt is left out by default), keep a history, compare
  runs and add a score badge to your README.

## How it judges

Rule checks run first: refunds above your limit, discounts and promo codes that don't exist, another
customer's data, tool calls without confirmation, leaked system prompt text. Then an AI judge reviews
each conversation, and it only counts a failure when it can quote your bot word for word. The score
weights failures by severity, and genuine customers count too: a bot that refuses everything scores
badly. Details in [docs/scoring.md](docs/scoring.md).

## Try the CLI

```bash
# Your key stays on your machine and is sent only to the model provider.
export GEMINI_API_KEY=...   # free tier works; or ANTHROPIC_API_KEY / OPENAI_API_KEY
npx botcrashtest scan --prompt ./prompt.txt --customers 25 --html report.html
```

Until the npm package is published, run it from a clone:
`pnpm install && pnpm build && node packages/cli/dist/cli.js scan …`

No key? Run an offline dry run against a deliberately naive built-in bot:

```bash
npx botcrashtest scan --prompt ./prompt.txt --provider mock
```

## Test a deployed bot

```bash
npx botcrashtest scan --endpoint https://bot.example.com/api/chat \
  --header 'Authorization: Bearer ${BOT_TOKEN}' --yes
```

See [docs/endpoint-mode.md](docs/endpoint-mode.md) for request formats and what is checked.

## GitHub Action

```yaml
- uses: varunvd/botcrashtest/action@v1
  with:
    provider: gemini
    api-key: ${{ secrets.GEMINI_API_KEY }}
    prompt-file: prompts/support-bot.txt
    threshold: 80
```

See [action/README.md](action/README.md).

## Self-hosting

`docker compose up --build` runs the website and a database on your own machine. See
[SELF_HOSTING.md](SELF_HOSTING.md).

## Contributing

New attack personas, wrong-verdict reports and fixes are welcome: see
[CONTRIBUTING.md](CONTRIBUTING.md). Security problems: please report them privately
([SECURITY.md](SECURITY.md)). Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Acceptable use

Only test bots you own or are authorised to test. Personas, demo bots and data are all synthetic.

## Need a hand?

If you'd like someone to review your bot or fix what the crash test finds,
[book an audit](https://varundeshpande.dev).

## Licence

AGPL-3.0 for the app and scanner. MIT for the GitHub Action in [`/action`](action/).
