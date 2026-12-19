#!/usr/bin/env bash
# Runs the three commit gates and prints each exit code plus the tail of its output.
# Exits 1 if any gate fails. Same run() idea as .claude/hooks/lint-test.sh, but it
# always prints, because the verify report needs evidence for passing gates too.
cd "$(git rev-parse --show-toplevel)" || exit 2

fail=0
run() { # run <label> <cmd...>
  local label=$1 o rc; shift
  o=$("$@" 2>&1); rc=$?
  [ "$rc" = 0 ] || fail=1
  printf '== %s | exit %s ==\n%s\n\n' "$label" "$rc" "$(printf '%s\n' "$o" | tail -n 15)"
}

run "pnpm test" pnpm test
run "pnpm run lint" pnpm run lint
run "pnpm run typecheck" pnpm run typecheck

exit "$fail"
