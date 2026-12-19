#!/usr/bin/env bash
# Classifies issues with `claude -p` and prints the validated result as JSON.
# Usage: scripts/triage.sh [issues.json]   (default: the fixture, so no GitHub access is needed)
#
# Why no --bare: --bare forces ANTHROPIC_API_KEY and ignores the logged-in session. Without it,
# the call also loads .claude/settings.json and CLAUDE.md, which is harmless here because
# --tools "" gives Claude no tools, so the PostToolUse hook never fires.
# The issues go through stdin so Claude needs no tool or permission to read them.
set -euo pipefail
cd "$(dirname "$0")/.."

issues=${1:-01-claude-code-in-action/fixtures/issues.json}

claude -p "Classify each issue as bug, feature, question or docs, give it a priority and a one-sentence summary. Return exactly one item per issue and keep its number." \
  --output-format json \
  --json-schema "$(cat scripts/triage.schema.json)" \
  --tools "" \
  --no-session-persistence \
  --disable-slash-commands \
  --max-budget-usd 0.50 \
  < "$issues" \
  | node scripts/validate-triage.ts "$issues"
