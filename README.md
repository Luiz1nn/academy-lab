# academy-lab

TypeScript and Python exercises from the [Anthropic Academy](https://anthropic.skilljar.com/) courses, done in public while I study.

## Courses

| # | Course | Folder | Status |
|---|--------|--------|--------|
| 1 | Claude Code in Action | `01-claude-code-in-action/` | complete |
| 2 | Introduction to subagents | `02-introduction-to-subagents/` | complete |
| 3 | Introduction to agent skills | `plugins/academy-release/` | complete |
| 4 | Introduction to Model Context Protocol | `04-introduction-to-mcp/` | in progress |

Notes for each course live in [`NOTES.md`](NOTES.md).

## Plugins

`plugins/academy-gates/` packages the hooks and the `verify` skill this repo uses, for any pnpm TypeScript repo with `test`, `lint` and `typecheck` scripts: lint and test on every edit, the three gates before Claude ends a turn, a force-push block and `/academy-gates:verify`. It runs with your privileges, so read it before you install it.

```
/plugin marketplace add Luiz1nn/academy-lab
/plugin install academy-gates@academy-lab
```

`plugins/academy-release/` packages the two release skills, for any Git repo:

- `/academy-release:release-notes` drafts the notes in the chat from the commits since the last release tag.
- `/academy-release:release` suggests the next version and writes `CHANGELOG.md`. It needs pnpm and a `test` script in `package.json`, and stops on a dirty work tree or failing tests.

Only `vX.Y.Z` tags count as releases. With none, the suggested version is `0.1.0`. Installed copies change only when `version` in the plugin's `plugin.json` does.

```
/plugin install academy-release@academy-lab
```

This repo runs both skills from the plugin's source, through symlinks in `.claude/skills/`, so here they are `/release` and `/release-notes`.

## Security

This repo is public, so no secret goes into Git:

- Local variables live in `.env` (ignored). Only `.env.example` is committed.
- AWS and GCP account and project IDs are passed as variables (`*.tfvars` is ignored). Terraform state lives in a remote backend.
- A [pre-commit](https://pre-commit.com/) hook runs [gitleaks](https://github.com/gitleaks/gitleaks) before every commit, and CI runs it again on every push.
- GitHub secret scanning with push protection is on.

To set up the environment:

```bash
pipx install pre-commit   # or: brew install pre-commit
pre-commit install
cp .env.example .env      # fill in locally
pnpm install
brew install uv           # the gates also run the Python checks
```

If a key leaks, revoke it right away. Rewriting history is not enough, because the key was already public.
