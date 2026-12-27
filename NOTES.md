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

## Course 3: Introduction to agent skills

### Summary

Six lessons, three new skills (`release-notes`, `release`, `review-branch`), one plugin (`academy-release`) and a first trigger eval.

- **A skill loads in stages.** The `description` is in context from the start and decides *when* the skill runs. The body loads when it is called and says *how*. Supporting files are not loaded on their own, so the body should say what they hold and when to read them.
- **`allowed-tools` approves, it does not restrict.** It skips the prompt for what it lists; everything else follows the session's permissions. `Bash(git log *)` also approved `git log --output=x`, which writes a file, so approve one script that takes no arguments. To block, use `disallowed-tools` or a `deny` rule.
- **Injected commands are a gate.** ``!`cmd` `` runs before Claude reads the skill, and a non-zero exit aborts the call. `check.sh` stops `/release` on a dirty tree because Claude never sees the steps. The same rule breaks a skill by accident: `git describe` exits 128 in a repo with no tags.
- **Side effects need a human.** `disable-model-invocation: true` keeps `release` manual and takes its description out of context. `release-notes` only drafts, so Claude may call it.
- **Define a rule once.** `commits.sh` alone decides that a release tag is `vX.Y.Z`. When `semver.md` had its own definition, a `course-3` tag hid a breaking change, and the suggestion would have been 1.2.1 instead of 2.0.0.
- **Pick the feature by who triggers it.** Always true: `CLAUDE.md`. A procedure used sometimes: skill. Must never fail: hook. Noisy reading: subagent. External system: MCP.
- **Skills and subagents combine.** `context: fork` with `agent: reviewer` makes the skill body the agent's task, so it must be a task and not a list of rules. The injected fetch solves the stale base the reviewer could not fix. Name the destination ref, or a `--single-branch` clone of another branch stays stale.
- **A plugin is not a copy of `.claude/`.** Commands gain a prefix, files run from a cache, and an agent's `hooks` field is ignored. In a headless run, the installed skill could not read its own `.md` files, so the rules moved into `SKILL.md`. With `version` set, a fix reaches users only after a bump.
- **Debug by stage.** Loaded, valid frontmatter, chosen, runs. `claude plugin validate` found 1 of 5 planted faults: it cannot see a misplaced file, a vague description or a failing command.
- **Measure triggering.** Claude can answer well without the skill, so check for the `Skill` call. Test phrases that are not in the description, plus near misses. Three runs prove little: a skill that fires 2 times in 3 still scores 3/3 in about 30% of rounds.

Details: PRs #23 to #27.

### Review questions

1. `/release-notes` works, but "prepare a release" never triggers it. Name two possible causes and how you tell them apart.
2. A skill has `allowed-tools: Bash(git log *)` and its body says "do not edit files". What can still change a file?
3. Why does `release` inject `check.sh` instead of asking Claude to run it, and when does the check not run at all?
4. You move `reviewer` and `review-branch` into a plugin. What stops working without an error, and how do you restore it?
5. A new description scores 10/10 and the old one scored 7/10. Can you say it is better? What else do you test?

### Answers

1. A vague `description`, or frontmatter that does not parse, which loads the skill with empty metadata. `claude plugin validate .claude/skills` reports the second and not the first. Also check that `disable-model-invocation` is not set.
2. Anything the session's permissions allow, including `Edit`, `Write` and other shell commands, plus `git log --output=x`, which is already approved. The body is an instruction, not a guarantee.
3. A non-zero exit aborts the call before Claude gets the steps, so the harness enforces the gate. With `disableSkillShellExecution` on, the script does not run, so step 1 also requires the text `check passed`.
4. The read-only hook, because plugin agents ignore `hooks`. Register it in the plugin's `hooks/hooks.json` with its script inside the plugin, limit it to the prefixed `agent_type`, point `agent:` at the prefixed name, and test that a write is blocked.
5. It suggests an improvement, but 10 runs can still be chance. Run more, on the same model, with phrases that are not in the description and near misses that must not trigger it.
