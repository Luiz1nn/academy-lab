# academy-lab

Public repo of TypeScript exercises from the Anthropic Academy courses. One folder per course (`01-claude-code-in-action/`).

## Rules

- Everything in the repo is written in English: code, comments, docs, file names, commit messages.
- Use pnpm (`packageManager` is pinned in `package.json`). Never run npm and never create `package-lock.json`.
- The repo is public: never commit secrets. Local values go in `.env` (ignored); only `.env.example` is versioned.

## Commands

| Command | What it does |
|---|---|
| `pnpm test` | `node --test`: runs every `*.test.ts` (Node runs TypeScript natively) |
| `pnpm run lint` | `biome check .` (lint, format, import order) |
| `pnpm run typecheck` | `tsc --noEmit` |

## Conventions

- Tests sit next to the code: `foo.ts` and `foo.test.ts`. Import with the `.ts` extension (`./foo.ts`).
- Use `node:assert/strict` and `node:test`. No test framework.
- `erasableSyntaxOnly` is on: no `enum`, `namespace` or constructor parameter properties, because Node only strips types.
- Biome formats with tabs and double quotes. Biome covers `*.ts`, `*.tsx` and `*.json` only, not Markdown.

## PostToolUse hook

`.claude/hooks/lint-test.sh` runs after every Edit or Write on a `.ts` or `.tsx` file. It runs `biome check` on the file, `tsc --noEmit` on the project and `node --test` on the sibling `<name>.test.ts`.

- On failure it prints to stderr and exits 2, so the output comes back to you. Fix the cause before moving on. The edit is already on disk; the hook does not undo it.
- If `node`, `node_modules/.bin/biome` or `node_modules/.bin/tsc` is missing it also exits 2. Run `pnpm install`.
- It only runs the sibling test. A test in another file that imports the edited file is not run: run `pnpm test` before committing.
- It does not stop a session from ending with failing tests. That would need a `Stop` hook.

## Workflow

- Before a commit, `pnpm test`, `pnpm run lint` and `pnpm run typecheck` must exit 0. pre-commit also runs gitleaks and basic file checks (`pre-commit install` once per clone).
- Do not rewrite history that is already on `origin`.
