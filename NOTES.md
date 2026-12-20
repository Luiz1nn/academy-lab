# Notes

Summary of each course (up to 1 page) and review questions.

## Course 1: Claude Code in Action

### Summary

Nine lessons, one repo: a pnpm TypeScript project where Claude Code checks its own work, and where nothing that must hold depends on Claude remembering it.

- **Instructions guide, code enforces.** `CLAUDE.md` (under 30 lines) holds only what Claude cannot discover: pnpm, no `enum`, the sibling-test rule. Rules that must never break go into hooks, permission rules or GitHub rulesets. Each layer can miss: an auto-mode run wrote files with a Bash heredoc and skipped the `Edit|Write` hook, and `stop-gates` and CI caught it.
- **Hooks.** Exit 2 blocks, exit 1 does not. `PreToolUse` stops a call before it runs (force pushes); `PostToolUse` feeds lint, type and test errors back after an edit; `Stop` runs the gates before a turn ends, blocks once (`stop_hook_active`), and blocks with JSON because exit 2 on `Stop` is ignored when stderr says "No such file". `CLAUDE_PROJECT_DIR` is where the session started; the input's `cwd` is where Claude works.
- **A skipped check must not look green.** Missing tools exit 2; a green `stop-gates` prints one line so a transcript tells a run from a skip.
- **Verification skill.** `verify` runs the gates and reads the diff against `origin/main` for weakened tests: `assert.ok(true)` keeps every gate green.
- **Permissions.** Deny, then ask, then allow: the first match in that order wins, however specific another rule is. Bash rules match command text and are not a security boundary. `Read` deny covers the file tools and `cat`, not a script that opens `.env` itself.
- **Long sessions.** Plan mode before edits, `/compact` with what to keep, rewind on drift, `/goal` with a condition the transcript can show, worktrees for parallel work.
- **Headless.** `claude -p --output-format json --json-schema`: data is in `structured_output`; check `is_error` first. `--bare` cut a run from US$ 0.35 to 0.009 but bills API credits. `--resume` chains a plan call and an execute call.
- **Cloud and CI.** A scheduled task starts from a fresh clone with no `node_modules` (a `SessionStart` hook installs them) and pushes to `claude/` branches. CI repeats the gates as a required check, because hooks only run inside a session. `claude-code-action` answers `@claude` with `dontAsk`, a turn cap and a dollar cap.
- **Trust.** Read the diff before the summary, check each claim against the transcript, get a cold review. A clean write-up is not proof of clean code.
- **Plugins.** `academy-gates` packages the hooks and `verify` for other repos. This repo runs it from source, because an installed plugin is not downloaded per clone, not loaded in cloud sessions, and would test a hook PR with the copy from `main`.

Details per lesson: [`01-claude-code-in-action/lessons.md`](01-claude-code-in-action/lessons.md) and the PRs #1 to #16.

### Review questions

1. A rule says "never force-push". Where does it belong (CLAUDE.md, hook, permission rule, ruleset), and what does each layer miss?
2. Why can an exit-2 `Stop` hook fail to block, and how do you block reliably?
3. All three gates are green after a change. What can still be wrong, and how do you catch it?
4. When is `--bare` the right choice for `claude -p`, and what does it cost you?
5. Why does this repo run its own plugin from source instead of installing it?

### Answers

1. CLAUDE.md is advice Claude may skip; a `PreToolUse` hook and a `Bash(...)` rule match command text, so `gh api` or an alias bypasses them; only the server-side ruleset holds. Use the hook for early feedback and the ruleset for enforcement.
2. On `Stop`, an exit 2 with empty stdout and "No such file" or "can't open" in stderr is treated as a missing script. Print `{"decision":"block","reason":...}` and exit 0.
3. A weakened test (`assert.ok(true)`, a narrowed test glob, a new `@ts-ignore`). Read the diff against `origin/main`, as `verify` does.
4. In scripts and CI that need no hooks, skills or `CLAUDE.md`: it is much cheaper and reproducible. It needs `ANTHROPIC_API_KEY` and bills API credits, not the plan.
5. A versioned `enabledPlugins` is not downloaded per clone, cloud sessions ignore the repo's marketplaces, and a hook change would be tested by the `main` copy. Each gap fails silently.
