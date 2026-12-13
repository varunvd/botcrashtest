#!/usr/bin/env bash
# A throwaway Postgres for end-to-end tests: fresh data directory, trust auth, localhost only.
# Uses the local install (Homebrew on macOS; preinstalled on GitHub's Ubuntu runners).
set -euo pipefail
PORT="${PG_PORT:-54329}"
BIN="$(dirname "$(command -v initdb 2>/dev/null || ls /usr/lib/postgresql/*/bin/initdb 2>/dev/null | sort -V | tail -1)")"
[ -x "$BIN/initdb" ] || { echo "Postgres (initdb) not found" >&2; exit 1; }
DIR="$(mktemp -d)"
trap 'rm -rf "$DIR"' EXIT
"$BIN/initdb" -D "$DIR/data" -U postgres --auth=trust -E UTF8 >/dev/null
exec "$BIN/postgres" -D "$DIR/data" -p "$PORT" -k "$DIR" -c listen_addresses=127.0.0.1 -c fsync=off -c max_connections=50
