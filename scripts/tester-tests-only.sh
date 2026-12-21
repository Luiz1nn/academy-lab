#!/usr/bin/env bash
# PreToolUse (Edit|Write) for the tester subagent: it may write only *.test.ts files inside the repo, never production code.
# Resolves the path against the session's cwd and refuses any symlink, even a dangling one, so ../ or a link to math.ts does not pass.
# shortcut: a new file under a symlinked directory is not resolved; fine while the repo has no symlinked folders outside .claude/skills.
command -v node >/dev/null || { echo "tester-tests-only: node is missing, so the path was not checked" >&2; exit 2; }
node -e '
const fs = require("fs");
const path = require("path");
const input = JSON.parse(fs.readFileSync(0, "utf8"));
const file = input.tool_input?.file_path ?? "";
const root = fs.realpathSync(process.env.CLAUDE_PROJECT_DIR || input.cwd);
let abs = path.resolve(input.cwd || root, file);
const isLink = fs.lstatSync(abs, { throwIfNoEntry: false })?.isSymbolicLink();
if (!isLink && fs.existsSync(abs)) abs = fs.realpathSync(abs);
const rel = path.relative(root, abs);
const inRepo = rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
if (!file || isLink || !inRepo || !abs.endsWith(".test.ts") || rel.split(path.sep).includes("node_modules")) {
  console.error(`Blocked: the tester writes only *.test.ts files inside the repo, not ${file || "(no path)"}. Production code stays as it is: report the bug instead.`);
  process.exit(2);
}
' || exit 2
