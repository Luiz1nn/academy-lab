#!/usr/bin/env bash
# PreToolUse (Bash) for the reviewer subagent: only read-only git commands pass, so the reviewer cannot change files through Bash.
# An allowlist, not a denylist: one listed git subcommand, no shell operators, no --output (git diff and log write a file with it), no --ext-diff or --textconv (they run programs from git config).
# shortcut: matches command text, not a sandbox; diff.external and textconv drivers set in git config still run on a plain git diff. Fine for a local reviewer.
command -v node >/dev/null || { echo "reviewer-readonly: node is missing, so the command was not checked" >&2; exit 2; }
node -e '
const cmd = JSON.parse(require("fs").readFileSync(0, "utf8")).tool_input?.command ?? "";
const readOnly = /^git (diff|log|show|status|merge-base|rev-parse|ls-files|blame)( |$)/;
// The shell drops quotes, so --ext""-diff reaches git as --ext-diff: check the flags without them.
// Braces are blocked because the shell expands --outpu{t=x,t=x} into --output=x after this check.
if (!readOnly.test(cmd) || /[;&|<>`$\\\n\r{}]/.test(cmd) || /--output|--ext-diff|--textconv/.test(cmd.replace(/["\x27]/g, ""))) {
  console.error("Blocked: the reviewer is read-only. Bash runs only git diff, log, show, status, merge-base, rev-parse, ls-files or blame, with no shell operators and no --output, --ext-diff or --textconv. Use Read, Grep and Glob for files.");
  process.exit(2);
}
' || exit 2
