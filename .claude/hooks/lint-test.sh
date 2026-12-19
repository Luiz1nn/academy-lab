#!/usr/bin/env bash
# PostToolUse (Edit|Write): runs biome and node:test on the edited .ts file. On failure: stderr + exit 2.
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
file=$(jq -r '.tool_input.file_path // empty')
case "$file" in
  */node_modules/*|*/dist/*|*/.claude/*) exit 0 ;;
  *.ts|*.tsx) ;;
  *) exit 0 ;;
esac
[ -x node_modules/.bin/biome ] || { echo "lint-test: biome is not installed (run pnpm install)" >&2; exit 0; }

out=""; fail=0
o=$(pnpm exec biome check --no-errors-on-unmatched "$file" 2>&1) || { fail=1; out+="== biome ==\n$o\n"; }

case "$file" in *.test.ts) t="$file" ;; *) t="${file%.*}.test.ts" ;; esac
if [ -f "$t" ]; then
  o=$(node --test "$t" 2>&1) || { fail=1; out+="== node --test $t ==\n$o\n"; }
fi

if [ "$fail" = 1 ]; then printf '%b' "$out" | tail -n 40 >&2; exit 2; fi
