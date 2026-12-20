#!/usr/bin/env bash
# PostToolUse (Edit|Write): runs biome, a typecheck and node:test on an edited .ts file.
# On failure it prints to stderr and exits 2, which sends the output back to Claude.
# Tests: only the sibling <name>.test.ts runs (fast); other tests that import the file run via `pnpm test`.

# Fail loudly for .ts files: exit 0 here would look like a green run.
need() { [ -x "$1" ] || command -v "$1" >/dev/null || { echo "lint-test: $1 is missing, so nothing was checked (run pnpm install)" >&2; exit 2; }; }

need node
# Node parses the hook JSON, so there is no jq dependency.
file=$(node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).tool_input?.file_path ?? ""' 2>/dev/null) || {
  echo "lint-test: could not read the hook input, so nothing was checked" >&2; exit 2
}
case "$file" in *.ts|*.tsx) ;; *) exit 0 ;; esac

# Check the file in its own checkout. CLAUDE_PROJECT_DIR stays where the session started, even when the file is
# in a worktree (EnterWorktree, a subagent with isolation: worktree, or a direct edit under .claude/worktrees/).
dir=$(dirname "$file")
if root=$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null); then
  rel=$(git -C "$dir" rev-parse --show-prefix)$(basename "$file") # --show-prefix sidesteps symlinked paths (/var vs /private/var)
else
  root=${CLAUDE_PROJECT_DIR:-.}; rel=$file
fi
cd "$root" || { echo "lint-test: cannot cd to $root, so nothing was checked" >&2; exit 2; }
case "$rel" in
  node_modules/*|*/node_modules/*|dist/*|*/dist/*|.claude/*) exit 0 ;;
esac
need node_modules/.bin/biome
need node_modules/.bin/tsc

out=""; fail=0
run() { # run <label> <cmd...>: keep the output only when the command fails
  local label=$1 o; shift
  o=$("$@" 2>&1) || { fail=1; out+="== $label =="$'\n'"$o"$'\n'; }
}

run biome node_modules/.bin/biome check --error-on-warnings --no-errors-on-unmatched "$file"
run tsc node_modules/.bin/tsc --noEmit

case "$file" in *.test.ts) t="$file" ;; *) t="${file%.*}.test.ts" ;; esac
[ -f "$t" ] && run "node --test $t" node --test --test-reporter=spec "$t"

if [ "$fail" = 1 ]; then printf '%s\n' "$out" | tail -n 60 >&2; exit 2; fi
