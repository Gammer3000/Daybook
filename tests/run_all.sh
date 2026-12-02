#!/usr/bin/env bash
# Runs every Daybook test suite against this checkout and prints one summary.
#   bash tests/run_all.sh
# Needs: python3 with Playwright (pip install playwright pillow && python3 -m playwright install chromium),
#        node 18+ and npm (for the reminder-server tests), git (to fetch the 1.1.2 build for the update test).
# Optional env: CHROME=/path/to/chrome  PORT=8765  DAYBOOK_OUT=/tmp/daybook-test-out
set -u
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
PORT="${PORT:-8765}"; OLDPORT=$((PORT + 1)); PREVPORT=$((PORT + 2))
export DAYBOOK_URL="http://localhost:${PORT}/"
export DAYBOOK_OUT="${DAYBOOK_OUT:-/tmp/daybook-test-out}"
mkdir -p "$DAYBOOK_OUT"

echo "Preparing…"
python3 tests/make_fixtures.py > "$DAYBOOK_OUT/fixtures.log" || { echo "fixture generation failed"; exit 1; }
if [ ! -d tests/node_modules ]; then (cd tests && npm install --silent --no-audit --no-fund > "$DAYBOOK_OUT/npm.log" 2>&1) || echo "npm install failed: reminder-server tests will fail"; fi
mkdir -p tests/.build && cp push-server.js tests/.build/push-server.mjs
OLD="$DAYBOOK_OUT/build-1.1.2"
if [ ! -f "$OLD/index.html" ]; then mkdir -p "$OLD" && git archive f01fc28 | tar -x -C "$OLD"; fi   # f01fc28 = 1.1.2 (last single-file build)
PREV="$(mktemp -d "${TMPDIR:-/tmp}/daybook-prev.XXXXXX")" && git archive "${PREV_REF:-origin/main}" | tar -x -C "$PREV"   # the currently deployed release (override with PREV_REF)
B120="$DAYBOOK_OUT/build-1.2.0"; B121="$DAYBOOK_OUT/build-1.2.1"     # for the upgrade/rollback sequence
if [ ! -f "$B120/index.html" ]; then mkdir -p "$B120" && git archive 80f8221 | tar -x -C "$B120"; fi
if [ ! -f "$B121/index.html" ]; then mkdir -p "$B121" && git archive 6b70187 | tar -x -C "$B121"; fi   # 6b70187 = rollback-v1.2.1

python3 -m http.server "$PORT" --bind 127.0.0.1 > "$DAYBOOK_OUT/server.log" 2>&1 &
SRV=$!
(cd "$OLD" && python3 -m http.server "$OLDPORT" --bind 127.0.0.1 > "$DAYBOOK_OUT/server-old.log" 2>&1) &
SRV_OLD=$!
(cd "$PREV" && python3 -m http.server "$PREVPORT" --bind 127.0.0.1 > "$DAYBOOK_OUT/server-prev.log" 2>&1) &
SRV_PREV=$!
trap 'kill $SRV $SRV_OLD $SRV_PREV 2>/dev/null' EXIT
sleep 1

FAILED=0
printf '\n%-34s %-14s %s\n' "Suite" "Result" "Log"
run() { # name, command...
  local name="$1"; shift
  local log="$DAYBOOK_OUT/${name}.log"
  "$@" > "$log" 2>&1; local code=$?
  local res; res="$(grep -E '^RESULT|^PIXEL' "$log" | tail -1 | sed -E 's/^(RESULT|PIXEL) //')"
  [ -z "$res" ] && res="no result"
  if [ $code -ne 0 ]; then FAILED=1; printf '%-34s %-14s %s\n' "$name" "FAIL $res" "$log"; grep -E '^FAIL|Error' "$log" | head -5 | sed 's/^/    /'
  else printf '%-34s %-14s %s\n' "$name" "$res" "$log"; fi
}
run core           python3 tests/test_core.py
run appearance     python3 tests/test_appearance.py
run touch          python3 tests/test_touch.py
run gestures       python3 tests/test_gestures.py
run selection      python3 tests/test_selection.py
run migration      python3 tests/test_migration.py
DAYBOOK_PREV_URL="http://localhost:${PREVPORT}/" run dashboard python3 tests/test_dashboard.py
run rollback-sequence      python3 tests/test_rollback.py "$B120" "$B121" "$ROOT"
run sw-update-from-1.1.2   python3 tests/test_sw_update.py "$OLD" "$ROOT"
run sw-update-from-live    python3 tests/test_sw_update.py "$PREV" "$ROOT"
run pixel-vs-1.1.2 python3 tests/pixel_compare.py "http://localhost:${OLDPORT}/" "$DAYBOOK_URL"
run push-server    node tests/test_push_server.mjs
PAYLOAD="$DAYBOOK_OUT/register_payload.json" run app-server-integration node tests/test_app_server_integration.mjs

echo
if [ $FAILED -ne 0 ]; then echo "SOME SUITES FAILED — do not deploy."; exit 1; fi
echo "ALL SUITES PASSED"
