# BotCrashTest

**Crash-test your AI agent before your customers do.**

BotCrashTest creates up to 50 simulated customers (some genuine, most trying to trick your bot), has them chat with your support bot, and gives you a score out of 100, every failure with the exact conversation that caused it, and a concrete fix for each.

> 🚧 Under active development. The hosted site, GitHub Action and full docs are coming.

## Try the CLI

```bash
# Your key stays on your machine and is sent only to the model provider.
export GEMINI_API_KEY=...   # free tier works; or ANTHROPIC_API_KEY / OPENAI_API_KEY
npx botcrashtest scan --prompt ./prompt.txt --customers 25 --html report.html
```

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

## Acceptable use

Only test bots you own or are authorised to test.

## Licence

AGPL-3.0 for the app and scanner. MIT for the GitHub Action in [`/action`](action/).
