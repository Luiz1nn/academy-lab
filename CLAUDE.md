# academy-lab

Public repo of TypeScript exercises from the Anthropic Academy courses. One folder per course (`01-claude-code-in-action/`).

## Rules

- Everything in the repo is in English: code, comments, docs, file names, commit messages.
- Use pnpm, never npm, and never create `package-lock.json`.
- The repo is public: never commit secrets. Local values go in `.env` (ignored); only `.env.example` is versioned.
- Before a commit, `pnpm test`, `pnpm run lint` and `pnpm run typecheck` must exit 0.
- Do not rewrite history that is already on `origin`.

## Conventions

- Tests sit next to the code: `foo.ts` and `foo.test.ts`. Import with the `.ts` extension (`./foo.ts`).
- Use `node:test` and `node:assert/strict`. No test framework.
- `erasableSyntaxOnly` is on: no `enum`, `namespace` or constructor parameter properties, because Node only strips types.
- Biome covers `*.ts`, `*.tsx` and `*.json`, not Markdown.

## PreToolUse hook

`.claude/hooks/block-force-push.sh` runs before every Bash call and exits 2 on `git push` with `--force`, `--force-with-lease`, `--force-if-includes`, `-f` or a `+refspec`. It matches the command text, so even a quoted `git push --force` in a commit message is blocked.

## PostToolUse hook

`.claude/hooks/lint-test.sh` runs after every Edit or Write on a `.ts` or `.tsx` file: `biome check`, `tsc --noEmit` and the sibling test.

- On failure it exits 2 and the output comes back to you. Fix the cause before moving on; the edit is already on disk.
- It only runs the sibling `<name>.test.ts`. A test in another file that imports the edited file is not run, so run `pnpm test` before committing.
