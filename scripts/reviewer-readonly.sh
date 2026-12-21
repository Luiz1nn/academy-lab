#!/usr/bin/env bash
# PreToolUse (Bash) for the reviewer subagent: only read-only git commands pass, so the reviewer cannot change files through Bash.
# An allowlist, not a denylist: one listed git subcommand, no shell operators, no --output (git diff and log write a file with it).
# shortcut: matches command text, not a sandbox; a git alias or diff.external in git config still runs what the config says. Fine for a local reviewer.
command -v node >/dev/null || { echo "reviewer-readonly: node is missing, so the command was not checked" >&2; exit 2; }
node -e '
const cmd = JSON.parse(require("fs").readFileSync(0, "utf8")).tool_input?.command ?? "";
const readOnly = /^git (diff|log|show|status|merge-base|rev-parse|ls-files|blame)( |$)/;
if (!readOnly.test(cmd) || /[;&|<>`$\\\n\r]|--output/.test(cmd)) {
  console.error("Blocked: the reviewer is read-only. Bash runs only git diff, log, show, status, merge-base, rev-parse, ls-files or blame, with no shell operators and no --output. Use Read, Grep and Glob for files.");
  process.exit(2);
}
' || exit 2
