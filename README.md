# academy-lab

TypeScript exercises from the [Anthropic Academy](https://anthropic.skilljar.com/) courses, done in public while I study.

## Courses

| # | Course | Folder | Status |
|---|--------|--------|--------|
| 1 | Claude Code in Action | `01-claude-code-in-action/` | in progress |

Notes for each course live in [`NOTES.md`](NOTES.md).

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
```

If a key leaks, revoke it right away. Rewriting history is not enough, because the key was already public.
