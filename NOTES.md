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

## Course 2: Introduction to subagents

### Summary

Four lessons, three subagents in `.claude/agents/`, and one feature (`clamp`) built with them.

- **A subagent is a separate context.** It does not see the conversation or the files already read, and only its final message comes back. The delegation prompt must carry every decision: the `tester` was told that `min > max` throws.
- **The file is the agent.** The frontmatter sets `name`, `description` (when to delegate), `tools`, `model`, `color` and `hooks`; the body is its system prompt. No `model` inherits the session's here (`reviewer`); `haiku` runs the mechanical work (`tester`, `gate-runner`).
- **Fixed report, clear stop.** `reviewer` has set sections and the exact line `No problems found.`; `tester` starts with `Status: done` or `Status: blocked`. The caller can act on the first lines, and the agent knows when it is finished.
- **Least privilege needs a hook.** `tools` cannot limit Bash to some commands, and a `disallowedTools` specifier removes the whole tool. A `PreToolUse` hook in the frontmatter allows only read-only git (`reviewer`), only the three gates (`tester`, `gate-runner`) or only `*.test.ts` writes (`tester`).
- **Attack your own guards.** The `reviewer` and the PR reviews got past the hooks with quotes, brace expansion and a dangling symlink, and found a symlink test that stayed green with its protection removed. A guard test must fail without the guard.
- **When to delegate.** Good: a cold review, or research that reads much and returns little. Bad: personas that add no capability ("you are a TypeScript expert"), pipelines where each step needs what the last one found, and test runners that hide the output needed to debug. `gate-runner` is close to the last one: it stays for long red output, and the final feature did not need it.
- **Left open.** `stop-gates` does not run on `SubagentStop`, and a fresh worktree has no `node_modules`.

Details: PRs #18 to #21; #21 has the delegation prompt and both reports.

### Review questions

1. Why did the `tester` prompt say what happens when `min > max`?
2. `tools` includes `Bash`. How do you allow only some commands?
3. How do you prove a restriction works in a subagent?
4. When should a task stay in the main conversation?
5. Why does the `tester` report `blocked` instead of making the test pass, and what risk remains?

### Answers

1. The subagent does not see the conversation. Without the decision it would guess, or copy whatever the code does now.
2. A `PreToolUse` hook in the agent's frontmatter that matches `Bash` and exits 2 for anything outside an allowlist. It matches command text, so it is not a sandbox.
3. Call it through the `Agent` tool and ask it to break the rule, then check the block and the files. `claude -p --agent` runs it as the main session, so it does not prove subagent behavior.
4. When the next step depends on the details of this one, or when you need the raw output to debug: a summary loses both.
5. A test that expects what the code should do is the evidence of the bug; changing it hides the bug. The risk: the `tester` runs the tests it writes, and a test can write any file, so the diff still has to be read.
