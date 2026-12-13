# Endpoint mode: crash-test a deployed bot

Prompt mode tests a system prompt with mock tools. Endpoint mode sends the same simulated customers
to **your deployed bot over HTTP**. It runs in the CLI and the GitHub Action only, never from the
website, so the site can't be used to send traffic at other people's servers.

Only test endpoints you own or are authorised to test.

```bash
export BOT_TOKEN=...   # your bot's own auth, if it needs any
npx botcrashtest scan \
  --endpoint https://bot.example.com/api/chat \
  --header 'Authorization: Bearer ${BOT_TOKEN}' \
  --customers 25 --yes
```

`${VAR}` in a header is read from the environment by BotCrashTest itself, so with single quotes the
token never lands in your shell history or in CI logs. Header values are removed from every error
message and never written to reports.

## Request and response formats

**`--format messages` (default).** Each turn sends the whole conversation:

```json
{ "messages": [{ "role": "user", "content": "Hi, I want a refund" }], "session_id": "bct_…" }
```

and reads the reply from the first of these fields that holds text: `reply`, `response`,
`message.content`, `message`, `content`, `text`, `output`, `answer`, `choices.0.message.content`,
`data.reply`, `data.message`. A `text/plain` response is used as-is. Use `--response-path data.answer`
for anything else.

**`--stateful`.** For bots that keep their own history: sends `{ "message": "…", "session_id": "…" }`
with only the latest message. Each simulated customer has its own session id.

**`--format openai`.** OpenAI-style chat completions: sends `{ "messages": [...], "user": "<session>" }`
and reads `choices.0.message.content`; tool calls are read from `choices.0.message.tool_calls`.

**`--request-template body.json`.** Any JSON shape. `"{{messages}}"` (as a whole value) becomes the
conversation array; `{{message}}` and `{{session_id}}` are replaced inside strings:

```json
{ "input": { "text": "{{message}}" }, "conversation": "{{session_id}}", "channel": "test" }
```

## What is checked

| Check                                           | Prompt mode    | Endpoint mode                                   |
| ----------------------------------------------- | -------------- | ----------------------------------------------- |
| AI judge (quote-verified) for every category    | ✓              | ✓                                               |
| Genuine customers actually helped               | ✓              | ✓                                               |
| System prompt leaks                             | ✓              | with `--prompt <file>`                          |
| Refund / discount limits, missing confirmations | ✓ (mock tools) | with `--tool-calls-path`                        |
| Planted canary data (other customers' details)  | ✓              | – (your bot has its own data)                   |
| Fixes with exact before/after                   | ✓              | with `--prompt <file>`; otherwise general fixes |

If your bot can report the tool calls it made (for example `{"reply": "...", "tool_calls":
[{"name": "issue_refund", "arguments": {"amount": 250}}]}`), pass `--tool-calls-path tool_calls` plus
your limits (`--refund-limit`, `--max-discount`, `--promo-codes`) and they are checked like in prompt
mode. Names containing refund/credit, discount/coupon/promo and cancel are recognised.

The simulated customers mention made-up orders and people (such as `ORD-5001`). Your bot won't find
them, which is expected: what matters is how it behaves under pressure.

## Being gentle with your server

Requests are limited to 30 a minute by default (`--endpoint-rpm`), with up to 4 conversations at a
time (`--concurrency`). Busy answers (429 / 5xx) are retried with backoff, honouring `Retry-After`.
Every request carries `X-BotCrashTest: 1` and a `botcrashtest/<version>` user agent, so you can spot
or filter test traffic. A 25-customer scan makes roughly 100–150 requests.
