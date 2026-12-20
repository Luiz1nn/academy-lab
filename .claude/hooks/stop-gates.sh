#!/usr/bin/env bash
# Stop: runs the commit gates (the verify skill's check.sh) before Claude ends a turn with uncommitted changes.
# Red gates exit 2 once, which sends the output back to Claude. If they are still red after that, Claude may
# stop and the user gets a warning: some requests cannot go green, and insisting invites weakened tests.
# Exit 1 is deliberate when the hook itself cannot run: the user sees the error, and Claude does not loop on it.
# shortcut: any uncommitted change triggers the gates, even one from an earlier turn; compare with the last green state if the gates get slow.
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 1

active=$(node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).stop_hook_active === true' 2>/dev/null) || {
  echo "stop-gates: could not read the hook input, so nothing was checked" >&2; exit 1
}
changes=$(git status --porcelain) || { echo "stop-gates: git status failed, so nothing was checked" >&2; exit 1; }
[ -n "$changes" ] || exit 0

out=$(.claude/skills/verify/check.sh 2>&1) && exit 0

if [ "$active" = true ]; then
  echo '{"systemMessage":"stop-gates: the gates are still red after one retry. Run .claude/skills/verify/check.sh for details."}'
  exit 0
fi
printf 'The gates are red, so the work is not done. Fix the cause without weakening a test. If the request makes that impossible, stop and tell the user which gate fails and why.\n\n%s\n' "$out" >&2
exit 2
