#!/usr/bin/env bash
# Classifies issues with `claude -p` and prints the validated result as JSON.
# Usage: scripts/triage.sh [issues.json]   (default: the fixture, so no GitHub access is needed)
#
# Why --bare: it skips CLAUDE.md, settings, hooks and skills, which cut the cost of one run from
# about $0.35 to $0.009. The price is that --bare ignores the logged-in session and bills the
# API key (ANTHROPIC_API_KEY, from the environment or from .env) against API credits.
# The issues go through stdin so Claude needs no tool or permission to read them.
# Cost guard: the ask rule in .claude/settings.json only matches the command text (a wrapper bypasses it); the real cap is --max-budget-usd below.
set -euo pipefail

# Resolve the argument against the caller's directory before moving to the repo root.
issues=""
if [ $# -gt 0 ]; then issues=$(node -p 'require("path").resolve(process.argv[1])' "$1"); fi
cd "$(dirname "$0")/.."
issues=${issues:-01-claude-code-in-action/fixtures/issues.json}
env_file=${ENV_FILE:-.env}

if [ -z "${ANTHROPIC_API_KEY:-}" ] && [ -f "$env_file" ]; then
  ANTHROPIC_API_KEY=$(grep '^ANTHROPIC_API_KEY=' "$env_file" | head -1 | cut -d= -f2- | tr -d "\"'") || true
  export ANTHROPIC_API_KEY
fi
: "${ANTHROPIC_API_KEY:?triage: set ANTHROPIC_API_KEY or add it to .env (--bare does not use your login)}"

claude -p "Classify each issue as bug, feature, question or docs, give it a priority and a one-sentence summary. Return exactly one item per issue and keep its number." \
  --bare \
  --output-format json \
  --json-schema "$(cat scripts/triage.schema.json)" \
  --tools "" \
  --no-session-persistence \
  --disable-slash-commands \
  --max-budget-usd 0.50 \
  < "$issues" \
  | node scripts/validate-triage.ts "$issues"
