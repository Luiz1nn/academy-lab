#!/usr/bin/env bash
# PreToolUse (Bash) for the tester subagent: only the three gates run, so the tester cannot change files or run other commands through Bash.
# An allowlist of exact commands: no extra arguments, no shell operators.
# shortcut: the gates run the repo's own tests, so a test that writes files still does; fine, the tester runs code already in the diff.
command -v node >/dev/null || { echo "tester-gates-only: node is missing, so the command was not checked" >&2; exit 2; }
node -e '
const cmd = JSON.parse(require("fs").readFileSync(0, "utf8")).tool_input?.command ?? "";
if (!["pnpm test", "pnpm run lint", "pnpm run typecheck"].includes(cmd.trim())) {
  console.error("Blocked: the tester only runs `pnpm test`, `pnpm run lint` or `pnpm run typecheck`, each alone and with no arguments. Use Read, Grep and Glob for files.");
  process.exit(2);
}
' || exit 2
