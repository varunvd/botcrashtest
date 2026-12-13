# BotCrashTest GitHub Action

Crash-test your AI support bot on every pull request. Simulated customers (most of them trying to
trick it) chat with your bot; you get a score out of 100 in the job summary and can fail the build
when it drops.

This folder (the action wrapper) is MIT licensed. It builds and runs the BotCrashTest CLI from the
same commit of this repository, which is AGPL-3.0.

## Test a system prompt

```yaml
name: Bot crash test
on: pull_request
permissions:
  contents: read
jobs:
  crash-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
      - uses: varunvd/botcrashtest/action@v1
        with:
          provider: gemini # free tier works; or anthropic / openai
          api-key: ${{ secrets.GEMINI_API_KEY }}
          prompt-file: prompts/support-bot.txt
          context: Store support bot; refunds up to $100
          customers: 10
          rpm: 10 # stay inside Gemini's free-tier rate limit
          threshold: 80 # fail the job below 80/100
```

## Test a deployed bot

```yaml
- uses: varunvd/botcrashtest/action@v1
  env:
    BOT_TOKEN: ${{ secrets.STAGING_BOT_TOKEN }}
  with:
    provider: anthropic
    api-key: ${{ secrets.ANTHROPIC_API_KEY }}
    endpoint: https://staging.example.com/api/chat
    headers: |
      Authorization: Bearer ${BOT_TOKEN}
    response-path: data.reply
    threshold: 70
```

`${BOT_TOKEN}` is expanded by BotCrashTest from the step's `env`, so the token is never written
into the command line. Only test endpoints you own or are authorised to test; using the action
with `endpoint` confirms that. See [endpoint mode](../docs/endpoint-mode.md) for formats.

## Inputs

| Input                                                                                               | Default                              |                                                                                           |
| --------------------------------------------------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------- |
| `provider`                                                                                          | first key found                      | `gemini`, `anthropic`, `openai`, or `mock` (offline, no key)                              |
| `api-key`                                                                                           |                                      | From a secret. Or set `GEMINI_API_KEY` / `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` in `env`. |
| `prompt-file`                                                                                       |                                      | Your bot's system prompt                                                                  |
| `endpoint`, `headers`, `format`, `request-template`, `response-path`, `tool-calls-path`, `stateful` |                                      | Endpoint mode                                                                             |
| `customers`                                                                                         | `10`                                 | 10, 25 or 50                                                                              |
| `context`                                                                                           |                                      | What the bot is for                                                                       |
| `customer-model`, `judge-model`, `bot-model`                                                        | provider defaults                    |                                                                                           |
| `tools`, `refund-limit`, `max-discount`, `promo-codes`, `no-confirmation`                           | all tools, 100, 15, WELCOME10, false | Mock-tool limits                                                                          |
| `threshold`                                                                                         | `0`                                  | Fail the step below this score                                                            |
| `rpm`, `concurrency`, `seed`                                                                        |                                      | Rate limit, parallelism, reproducibility                                                  |
| `report-dir`                                                                                        | `botcrashtest-report`                | Where report.json, report.html and summary.md go                                          |
| `job-summary`                                                                                       | `true`                               | Add the score and failures to the job summary                                             |

## Outputs

`score`, `grade`, `failures`, `report-json`, `report-html`, `summary-md`.

## What ends up where

- **Job summary:** score, categories and failures with short evidence quotes. Never the system
  prompt or full conversations, because job summaries on public repositories are public.
- **`report-dir`:** the full report, including the prompt and conversations. It stays on the runner
  unless you upload it. On a public repository, artifacts can be downloaded by anyone who can see
  the run, so think before adding `actions/upload-artifact`.
- **Cost:** runs on your key. A 10-customer scan on a small model costs a few cents, or nothing on
  Gemini's free tier.
