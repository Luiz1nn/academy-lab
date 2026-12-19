#!/usr/bin/env bash
# PreToolUse (Bash): blocks `git push` with --force, --force-with-lease, --force-if-includes, --mirror, -f or a +refspec.
# Enforces CLAUDE.md "Do not rewrite history that is already on origin". Exit 2 sends the reason back to Claude.
# shortcut: regex on the command text, so a quoted "git push --force" in a commit message and `git stash push -f` are blocked too; move to a real shell parser if that gets annoying.
# Not a real lock: an alias or `gh api` bypasses it. The server-side guard is a GitHub ruleset on main with "Block force pushes".
command -v node >/dev/null || { echo "block-force-push: node is missing, so the push was not checked" >&2; exit 2; }
node -e '
const raw = JSON.parse(require("fs").readFileSync(0, "utf8")).tool_input?.command ?? "";
const cmd = raw.replace(/\\\r?\n/g, " "); // a backslash-newline continues the command
const forced = /\bgit\b[^;&|\n]*\bpush\b[^;&|\n]*(\s--(force|mirror)|\s-[a-zA-Z]*f|\s\+\S)/;
if (forced.test(cmd)) {
  console.error("Blocked: force push rewrites history on origin (CLAUDE.md). Use a regular git push, or ask the user to run it.");
  process.exit(2);
}
' || exit 2
