#!/bin/sh
# Temporary local copy with an empty database: test_env.sh <script.py> [args]. Stops by itself.
# PACKS=content tests the public topics alone. WEB=<dir> reuses a test build, to run parts side by side.
set -e
H=$(cd "$(dirname "$0")/.." && pwd); T=$(mktemp -d /tmp/hsk1-XXXXXX); P=${PORT:-18471}
[ -n "$WEB" ] || { WEB=$T/web; (cd "$H/web" && VITE_TEST=1 npx vite build --outDir "$T/web" --emptyOutDir --logLevel error); }
[ -x "$H/server/target/debug/hsk1" ] || (cd "$H/server" && cargo build -q)
HSK_ADDR=127.0.0.1:$P HSK_DB=$T/t.db HSK_PACKS=${PACKS:-$H/content:$H/private/pack} HSK_WEB=$WEB timeout 600 "$H/server/target/debug/hsk1" & S=$!
trap 'kill $S 2>/dev/null; wait $S 2>/dev/null || true; rm -rf "$T"; echo DOWN' EXIT
for _ in $(seq 50); do HSK_ADDR=127.0.0.1:$P "$H/server/target/debug/hsk1" health 2>/dev/null && break; sleep .1; done
kill -0 $S
python3 "$@" "http://127.0.0.1:$P"
