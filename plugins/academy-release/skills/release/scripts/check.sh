#!/bin/sh
# Release gate: exits 1 if the work tree is dirty or the tests fail.
set -eu
cd "$(git rev-parse --show-toplevel)"

# The flag is explicit because status.showUntrackedFiles=no would hide new files.
dirty=$(git status --porcelain --untracked-files=normal)
if [ -n "$dirty" ]; then
  printf 'check failed: the work tree is dirty\n%s\n' "$dirty"
  exit 1
fi

if ! output=$(pnpm test 2>&1); then
  printf 'check failed: pnpm test\n%s\n' "$(printf '%s\n' "$output" | tail -n 20)"
  exit 1
fi

echo "check passed: clean work tree and tests pass"
