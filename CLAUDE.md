# academy-lab

Public repo of exercises from the Anthropic Academy courses, in TypeScript and, from course 4, Python. One folder per course (`01-claude-code-in-action/`).

## Rules

- Everything in the repo is in English: code, comments, docs, file names, commit messages.
- Use pnpm, never npm, and never create `package-lock.json`.
- Python uses uv, never pip: `uv add --directory <course folder> <package>`, and commit `uv.lock`.
- The repo is public: never commit secrets. Local values go in `.env` (ignored); only `.env.example` is versioned.
- Before a commit, `pnpm test`, `pnpm run lint` and `pnpm run typecheck` must exit 0. They cover both languages and need uv installed.
- Run those three with no arguments: each chains several tools, so an argument reaches only the last one. For one test file use `node --test <file>` or `uv run --directory <course folder> pytest <file>`. To fix lint and format use `pnpm exec biome check --write .`, and `ruff check --fix` or `ruff format` through `uv run --directory <course folder>`.
- A Stop hook runs the gates when a turn ends with uncommitted or unmerged changes; fix red gates, never weaken a test.
- Do not rewrite history that is already on `origin`.

## Conventions

- Tests sit next to the code: `foo.ts` and `foo.test.ts`. Import with the `.ts` extension (`./foo.ts`).
- Use `node:test` and `node:assert/strict`. No test framework.
- `erasableSyntaxOnly` is on: no `enum`, `namespace` or constructor parameter properties, because Node only strips types.
- Biome covers `*.ts`, `*.tsx` and `*.json`, not Markdown.

## Python

- Each Python folder is its own uv project. The `test`, `lint` and `typecheck` scripts in `package.json` name it in `--directory`, so a new one must be added there or nothing checks it.
- Tests sit next to the code: `foo.py` and `test_foo.py`. Use pytest.
- ruff lints and formats, and pyright runs in strict mode.

## Hooks

The hooks and `verify` are the `academy-gates` plugin's source (`plugins/academy-gates/`), run through `.claude/settings.json` and a `.claude/skills/verify` symlink. Never add `--plugin-dir` or install the plugin here: every hook would run twice. `release` and `release-notes` work the same way: they are the `academy-release` plugin's source, symlinked into `.claude/skills/`; bump its `version` when they change. A PreToolUse hook blocks forced pushes; it matches command text, so a commit message quoting one is blocked too.

The PostToolUse `lint-test.sh` runs after every Edit or Write on a `.ts` or `.tsx` file: `biome check`, `tsc --noEmit` and the sibling test. It skips `.py` files without a word, so after editing one run the three gates yourself.

- On failure it exits 2 and the output comes back to you. Fix the cause before moving on; the edit is already on disk.
- It only runs the sibling `<name>.test.ts`. A test in another file that imports the edited file is not run, so run `pnpm test` before committing.
