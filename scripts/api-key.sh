# Sourced from the repo root by the scripts that run `claude --bare`, which needs ANTHROPIC_API_KEY (environment or .env).
env_file=${ENV_FILE:-.env}

if [ -z "${ANTHROPIC_API_KEY:-}" ] && [ -f "$env_file" ]; then
  ANTHROPIC_API_KEY=$(grep '^ANTHROPIC_API_KEY=' "$env_file" | head -1 | cut -d= -f2- | tr -d "\"'") || true
  export ANTHROPIC_API_KEY
fi
: "${ANTHROPIC_API_KEY:?set ANTHROPIC_API_KEY or add it to .env (--bare does not use your login)}"
