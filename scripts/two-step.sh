#!/usr/bin/env bash
# Plans labels for the fixture issues in one `claude -p` call and writes them to dist/labels.json in a second one.
# Usage: scripts/two-step.sh
#
# Only the first call receives the issues. The second one knows them, and the plan, because it resumes the same session.
# That is why --no-session-persistence (used in triage.sh) cannot be used here.
# Each call gets only what its step needs: planning has no tools, execution has Edit alone.
# Edit and not Write: --bare only has Bash, Edit and Read, and it silently drops any other name in --tools.
# Cost: --bare bills the API key, as in triage.sh. Each call has its own --max-budget-usd.
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/api-key.sh

issues=01-claude-code-in-action/fixtures/issues.json
out=dist/labels.json
mkdir -p dist # ignored by Git, so a fresh clone does not have it
rm -f "$out" # a file from an earlier run must not pass the check below

# Prints one field of a claude JSON result read from stdin, or fails with the error that claude reported.
field() {
  node -e '
let r;
try { r = JSON.parse(require("fs").readFileSync(0, "utf8")); } catch { r = { is_error: true, result: "no valid JSON in the output" }; }
const value = r[process.argv[1]];
if (r.is_error || value === undefined) {
  console.error(`two-step: claude failed: ${r.is_error ? (r.result ?? r.subtype) : `no ${process.argv[1]} in the output`}`);
  process.exit(1);
}
console.log(typeof value === "number" ? value.toFixed(4) : value);
' "$1"
}

# `|| true`: claude exits non-zero on an error, and field() reports the reason from the JSON.
plan=$(claude -p "Plan one label (bug, feature, question or docs) for each issue. Reply with one line per issue: number, label, reason." \
  --bare \
  --output-format json \
  --tools "" \
  --max-budget-usd 0.10 \
  < "$issues") || true
session_id=$(field session_id <<<"$plan")
field result <<<"$plan" >&2

executed=$(claude -p "Execute the plan: create $out with the Edit tool (empty old_string), a JSON array with one {\"number\", \"label\"} object per issue." \
  --resume "$session_id" \
  --bare \
  --output-format json \
  --tools Edit \
  --permission-mode acceptEdits \
  --max-budget-usd 0.10 \
  < /dev/null) || true
cost=$(field total_cost_usd <<<"$executed") # a resumed run reports the total of the whole conversation

# Check the file itself: claude can say it wrote it when it did not.
node -e '
const { readFileSync } = require("fs");
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const numbers = (items) => items.map((item) => item.number).sort((a, b) => a - b).join();
const [issues, labels] = process.argv.slice(1).map(read);
if (numbers(labels) !== numbers(issues)) throw new Error("the issue numbers do not match");
const bad = labels.find((item) => !["bug", "feature", "question", "docs"].includes(item.label));
if (bad) throw new Error(`issue ${bad.number}: invalid label`);
' "$issues" "$out" 2>/dev/null || { echo "two-step: $out is missing or does not have one valid label per issue" >&2; exit 1; }

echo "two-step: ok, wrote $out, cost \$$cost" >&2
