#!/usr/bin/env bash
# Stop: runs the commit gates (the verify skill's check.sh) before Claude ends a turn with uncommitted changes or commits that are not in origin/main.
# Red gates block once, which sends the output back to Claude. If they are still red after that, Claude may
# stop and the user gets a warning: some requests cannot go green, and insisting invites weakened tests.
# It blocks with JSON, not exit 2: on Stop, exit 2 does not block if stderr contains "No such file", and a failing test can print that.
# Exception to "a skipped check must not look green" (NOTES.md): if the hook itself cannot run, exit 1 lets Claude stop.
# The user sees the error, and Claude does not loop on something it may be unable to fix.
# shortcut: any such change triggers the gates, even one from an earlier turn; compare with the last green state if the gates get slow.
input=$(cat)
# The plugin's own check.sh, resolved from this script: the plugin runs from --plugin-dir or the install cache, never the repo.
check="$(cd "$(dirname "$0")/.." && pwd)/skills/verify/check.sh"
read_input() { printf '%s' "$input" | node -p "const i = JSON.parse(require('fs').readFileSync(0, 'utf8')); $1" 2>/dev/null; }
active=$(read_input 'i.stop_hook_active === true') || {
  echo "stop-gates: could not read the hook input, so nothing was checked" >&2; exit 1
}
# Check the checkout Claude works in: cwd follows EnterWorktree and cd, while CLAUDE_PROJECT_DIR stays where the session started.
cwd=$(read_input 'i.cwd ?? ""')
root=$(git -C "${cwd:-${CLAUDE_PROJECT_DIR:-.}}" rev-parse --show-toplevel 2>/dev/null) || root=${CLAUDE_PROJECT_DIR:-.}
cd "$root" || exit 1

changes=$(git status --porcelain) || { echo "stop-gates: git status failed, so nothing was checked" >&2; exit 1; }
# Without origin/main the count is empty, not 0, so the gates run.
ahead=$(git rev-list --count origin/main..HEAD 2>/dev/null)
[ -z "$changes" ] && [ "$ahead" = 0 ] && exit 0

# Green prints a line for the user, so a transcript tells a green run from a skip (which stays silent).
out=$("$check" 2>&1) && { echo '{"systemMessage":"stop-gates: gates green"}'; exit 0; }

if [ "$active" = true ]; then
  echo '{"systemMessage":"stop-gates: the gates are still red after one retry. Run /academy-gates:verify for details."}'
  exit 0
fi
printf '%s' "$out" | node -e '
const reason = "The gates are red, so the work is not done. Fix the cause without weakening a test. If the request makes that impossible, stop and tell the user which gate fails and why.\n\n" + require("fs").readFileSync(0, "utf8");
console.log(JSON.stringify({ decision: "block", reason }));
'
