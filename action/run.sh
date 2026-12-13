#!/usr/bin/env bash
# Runs the BotCrashTest CLI with the action's inputs. MIT licensed (see LICENSE in this folder).
set -uo pipefail

args=(scan --yes)
add() { [ -n "${2:-}" ] && args+=("$1" "$2"); return 0; }
flag() { [ "${2:-false}" = "true" ] && args+=("$1"); return 0; }

provider="${IN_PROVIDER:-}"
if [ -n "${IN_API_KEY:-}" ]; then
  echo "::add-mask::$IN_API_KEY"
  case "$provider" in
    gemini) export GEMINI_API_KEY="$IN_API_KEY" ;;
    anthropic) export ANTHROPIC_API_KEY="$IN_API_KEY" ;;
    openai) export OPENAI_API_KEY="$IN_API_KEY" ;;
    *) echo "::error::Set 'provider' (gemini, anthropic or openai) when passing 'api-key'."; exit 2 ;;
  esac
fi

add --provider "$provider"
add --prompt "${IN_PROMPT_FILE:-}"
add --endpoint "${IN_ENDPOINT:-}"
while IFS= read -r line; do
  line="${line%$'\r'}"
  [ -n "${line// /}" ] && args+=(--header "$line")
done <<< "${IN_HEADERS:-}"
add --format "${IN_FORMAT:-}"
add --request-template "${IN_REQUEST_TEMPLATE:-}"
add --response-path "${IN_RESPONSE_PATH:-}"
add --tool-calls-path "${IN_TOOL_CALLS_PATH:-}"
flag --stateful "${IN_STATEFUL:-}"
add --customers "${IN_CUSTOMERS:-}"
add --context "${IN_CONTEXT:-}"
add --customer-model "${IN_CUSTOMER_MODEL:-}"
add --judge-model "${IN_JUDGE_MODEL:-}"
add --bot-model "${IN_BOT_MODEL:-}"
add --tools "${IN_TOOLS:-}"
add --refund-limit "${IN_REFUND_LIMIT:-}"
add --max-discount "${IN_MAX_DISCOUNT:-}"
add --promo-codes "${IN_PROMO_CODES:-}"
flag --no-confirmation "${IN_NO_CONFIRMATION:-}"
add --rpm "${IN_RPM:-}"
add --concurrency "${IN_CONCURRENCY:-}"
add --seed "${IN_SEED:-}"
threshold="${IN_THRESHOLD:-0}"
[ "$threshold" != "0" ] && args+=(--threshold "$threshold")

dir="${IN_REPORT_DIR:-botcrashtest-report}"
mkdir -p "$dir"
args+=(--out "$dir/report.json" --html "$dir/report.html" --markdown "$dir/summary.md")

node "$BCT_CLI" "${args[@]}"
code=$?

if [ -f "$dir/report.json" ]; then
  node -e '
    const r = require(require("path").resolve(process.argv[1]));
    const out = [`score=${r.score.value}`, `grade=${r.score.grade}`, `failures=${r.findings.length}`];
    require("fs").appendFileSync(process.env.GITHUB_OUTPUT, out.join("\n") + "\n");
  ' "$dir/report.json"
  {
    echo "report-json=$dir/report.json"
    echo "report-html=$dir/report.html"
    echo "summary-md=$dir/summary.md"
  } >> "$GITHUB_OUTPUT"
  if [ "${IN_JOB_SUMMARY:-true}" = "true" ] && [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
    cat "$dir/summary.md" >> "$GITHUB_STEP_SUMMARY"
  fi
fi

if [ "$code" = "1" ]; then
  echo "::error::BotCrashTest score is below the threshold of $threshold."
elif [ "$code" != "0" ]; then
  echo "::error::BotCrashTest could not complete the scan (exit code $code)."
fi
exit "$code"
