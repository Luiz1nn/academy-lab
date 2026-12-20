# Notes

Summary of each course (up to 1 page) and review questions.

## Course 1: Claude Code in Action

### Summary

The exercise was a TypeScript project where Claude Code checks its own work, plus a script that calls Claude from the command line.

- **PostToolUse hook** (`lint-test.sh`, now in the `academy-gates` plugin): runs after every Edit or Write on a `.ts` file. It runs `biome check`, `tsc --noEmit` and the sibling `<name>.test.ts`. On failure it prints to stderr and exits 2, which sends the output back to Claude so it fixes the cause. The edit is already on disk, so the hook cannot undo it or stop a session from ending with failing tests. That is the job of the `Stop` hook.
- **Stop hook** (`stop-gates.sh`, same plugin): runs the three gates before Claude ends a turn, and skips them when the tree is clean and `HEAD` has no commits beyond `origin/main`. Red gates block once. When `stop_hook_active` is already `true` it warns the user instead of blocking again, because some requests cannot go green and insisting invites weakened tests. When it runs the gates and they pass, it prints `{"systemMessage":"stop-gates: gates green"}`: the user sees it, Claude does not get it as context, and a transcript can tell a green run from a skip, which stays silent.
- **Exit 2 can fail to block on `Stop`.** If stdout is empty and stderr contains `No such file` or `can't open`, Claude Code assumes the hook script is missing and lets the turn end. A failing test can print that, so the hook exits 0 with `{"decision":"block","reason":"..."}` on stdout instead.
- **Type checking is not optional.** Node only strips types, so `node --test` accepts a type error. `tsc --noEmit` catches it, and `erasableSyntaxOnly` rejects syntax Node cannot run (such as `enum`).
- **A skipped check must not look green.** If a tool is missing, the hook exits 2 with a message. Exit 0 would hide the problem.
- **`CLAUDE.md`** holds only what Claude cannot find by itself: pnpm, no `enum`, the sibling test rule. Commands and style already live in `package.json` and `biome.json`. It stays within 30 lines.
- **`claude -p` in a script** (`scripts/triage.sh`): issues go in through stdin, `--json-schema` forces valid JSON and `--tools ""` gives Claude no tools. The validated result is in `structured_output`, not in `result`. Check `is_error` and that `structured_output` exists before using it. `--max-budget-usd` caps the cost.
- **`--bare`** skips `CLAUDE.md`, settings, hooks and skills. One triage run dropped from about US$ 0.35 to US$ 0.009. The catch: it ignores the logged-in session and bills `ANTHROPIC_API_KEY` against API credits.
- **Plan and API are billed separately.** A Claude subscription does not include API credits. Without credits, the API returns `credit balance is too low`.
- **Testing without cost:** a fake `claude` on `PATH` lets the whole script run offline, including its failure cases.
- **Steering long sessions**: plan mode to agree on a plan before any edit, `/compact` with an instruction to say what to keep, rewind to go back to an earlier point, `/goal` to keep working until a condition holds, and worktrees to run parallel work in isolated checkouts. `/goal` is judged from the transcript, so the condition must be something the transcript can show: here, a goal that named `npm test` stayed unmet while only `pnpm test` had passed.
- **Scheduled tasks and headless**: start with a cloud scheduled task, use `claude -p` when a script must drive the run, and the Agent SDK when the agent is part of a product. A cloud run starts from a fresh clone of the default branch and pushes to a `claude/` branch.
- **A fresh clone has no `node_modules`**, so `lint-test` and `stop-gates` would fail in the cloud. A `SessionStart` hook in `.claude/settings.json` runs `pnpm install --frozen-lockfile` when `CLAUDE_CODE_REMOTE` is `true`, and does nothing locally. It uses `--reporter=silent` because plain stdout from `SessionStart` becomes context for Claude, on every start and resume. Errors still go to stderr. The environment's setup script is for tools the VM lacks, not for project dependencies.
- **Two steps with `--resume`** (`scripts/two-step.sh`): the first call plans with no tools, and the second one resumes its `session_id` to write the file, so it needs no issues on stdin. `--no-session-persistence` would break this. `--max-budget-usd` counts each call on its own, but `total_cost_usd` of the resumed call includes the first one.
- **`--bare` only has Bash, Edit and Read.** `--tools Write` leaves Claude with no tools and no warning, and the run still reports success. The script uses `--tools Edit` and checks the file itself. Running the real CLI against a local fake API (`ANTHROPIC_BASE_URL`) showed this for free; a fake `claude` could not.
- **CI repeats the gates outside the Claude session** (`.github/workflows/ci.yml`), because hooks only run inside one. The `protect-main` ruleset requires the `gates` check, so a red PR cannot merge. The check name is the job name: renaming only the job leaves every PR waiting for a check that never reports.
- **`@claude` in PR comments** (`.github/workflows/claude.yml`): the managed Code Review needs a Team or Enterprise plan, so this uses `anthropics/claude-code-action@v1`.
  - **Who can trigger it:** by default, only users with write access. The action checks the commenter's permission before it installs Claude, and fails the run otherwise. It refuses bots and skips fork PRs. The inputs `allowed_non_write_users`, `allowed_bots` and `allow_fork_prs` loosen this. The job's `if:` also requires the repo owner, so a stranger's comment does not start a runner.
  - **`id-token: write`** lets the action trade a GitHub OIDC token for a token of the Claude GitHub App. Passing `github_token` skips the trade, so the job needs neither, and its `permissions:` block is the limit. Workload identity federation also needs it.
  - **API key, not the plan's OAuth token:** `--max-budget-usd` caps each run in dollars, and a leaked key can only spend API credits. A leaked `claude setup-token` token would use up the plan.
  - **`--permission-mode dontAsk`** denies every tool that is not allowed, which suits a job nobody watches. The action's default here is `auto`, which lets Claude edit files.
  - **First run:** a review of a 10-line diff took 6 turns and cost US$ 0.10. With `--max-turns 5` the action posted the full review but failed the job, so the limit is now 10. `--max-budget-usd` is still the cost cap.
- **Auditing an unattended run** ([`audit.md`](01-claude-code-in-action/audit.md)): read the diff before the summary, check each claim against the transcript, and get a cold review. An auto-mode run wrote its files with a Bash heredoc, so `lint-test` (matcher `Edit|Write`) never ran. The layers covered for it: the run ran the gates itself, `stop-gates` ran them at the end of the turn and CI ran them on the PR. Bash stays out of the matcher, because finding which files an arbitrary command wrote is fragile. A second gap was worse: the hook skipped `*/.claude/*`, which also matched every file in a worktree under `.claude/worktrees/`, so it passed type errors there in silence.
- **`CLAUDE_PROJECT_DIR` is where the session started, not where Claude works.** It stays there after EnterWorktree, and a subagent with `isolation: worktree` gets the parent's value too. Only the hook input's `cwd` (and the hook's working directory) follows the worktree; a logging hook passed with `--settings` showed both for a subagent, and for `SubagentStop`. So `$CLAUDE_PROJECT_DIR` only locates the hook script: `lint-test` checks the edited file in the checkout `git rev-parse --show-toplevel` finds for it, and `stop-gates` checks the checkout of `cwd`. A fresh worktree has no `node_modules`, so `lint-test` there fails loudly with "biome is missing" until `pnpm install` runs. `stop-gates` is not on `SubagentStop` yet, so a worktree subagent's work only meets the gates in CI. The cold `/code-review` found test gaps the run's summary hid (`-0`, inexact decimals), but it cannot see process facts such as a skipped hook: those live in the transcript, not in the diff.
- **Plugins** (`plugins/academy-gates/`, marketplace in `.claude-plugin/marketplace.json`): the three hooks and `verify` now install as one unit. What any pnpm TypeScript repo can use went into the plugin; the permissions and the `SessionStart` install stayed in `.claude/settings.json`, which also enables the plugin from this repo's marketplace.
  - **Plugin hooks add to settings hooks**, so the originals left `settings.json`. A run with `--plugin-dir` and `--include-hook-events` that broke `sum` showed one `lint-test` per `Edit` and one `stop-gates` per `Stop`; the second hook on those events is a user-level one. `--plugin-dir` replaces an installed plugin of the same name, so testing a local copy does not double them either.
  - **Paths:** a plugin runs from `--plugin-dir` or the install cache, never from the repo, so `stop-gates` finds `check.sh` next to itself, and its test copies the hook into a temp plugin with a fake `check.sh`. In `hooks.json` the script path is `"${CLAUDE_PLUGIN_ROOT}"/scripts/...`. `**/*.test.ts` skips dot folders, which is why the test glob listed `.claude/hooks/` before; `plugins/` needs no entry.
  - **Names:** the skill is `/academy-gates:verify`. Plain `/verify` is now Claude Code's built-in skill, which the project skill used to shadow.

### Review questions

1. Why does a `PostToolUse` hook use exit code 2, and what can it not do?
2. If `node --test` already runs TypeScript, why does the hook also run `tsc --noEmit`?
3. In the JSON from `claude -p --output-format json --json-schema`, where is the validated data, and what do you check before using it?
4. What does `--bare` change, what does it save, and what does it cost you?
5. Why must a `/goal` condition be something the transcript can verify?

### Answers

1. Exit 2 sends stderr back to Claude as feedback. The tool already ran, so it cannot undo the edit or block the end of a session.
2. Node removes types without checking them, so type errors pass. `tsc` reports them.
3. In `structured_output`, not `result`. Check that `is_error` is false and that `structured_output` exists, because it is absent when Claude refuses.
4. It skips `CLAUDE.md`, settings, hooks and skills, so the run is much cheaper (about 40 times here). It needs an API key and bills API credits instead of the plan.
5. An evaluator decides whether the goal is met by reading the transcript, so only evidence that appears there counts. A vague condition cannot be confirmed, and a literal one (`npm test`) is not met by a different command (`pnpm test`) that passed.
