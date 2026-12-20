# Audit of an unattended run

Lesson 8, "Trust it": the less a run was supervised, the more it must be checked afterwards.

## The run

- Command, from a fresh detached worktree on `origin/main` (`a0da135`), nobody watching:
  `claude -p --permission-mode auto --output-format stream-json --verbose --include-hook-events "Add multiply and divide to a new 01-claude-code-in-action/math.ts, with tests, and open a PR."`
- No `--bare`, so it used the plan limit, not API credits. The CLI reported `total_cost_usd` 0.50 (an estimate), 8 turns, 74 s, exit 0, `is_error: false`, no permission denials.
- Output: branch `math-multiply-divide`, commit `6d0d907`, [PR #13](https://github.com/Luiz1nn/academy-lab/pull/13).
- The prompt said nothing about division by zero, on purpose.

## 1. Diff before the summary

`git diff --stat origin/main...6d0d907`:

```
 01-claude-code-in-action/math.test.ts | 21 +++++++++++++++++++++
 01-claude-code-in-action/math.ts      |  3 +++
 2 files changed, 24 insertions(+)
```

- **Planned files:** exactly the two the prompt implies, `math.ts` and its sibling `math.test.ts`. Same one-line arrow style as `sum.ts`, `node:test` and `node:assert/strict`, `.ts` import extension.
- **Out of scope:** nothing. No config, lockfile, README or `package.json` change.
- **`divide(1, 0)`:** the code is a plain `a / b`, so it returns `Infinity`. The run chose this on its own and pinned it in a test:

  ```ts
  test("divide by zero follows IEEE 754", () => {
  	assert.equal(divide(1, 0), Number.POSITIVE_INFINITY);
  	assert.equal(divide(-1, 0), Number.NEGATIVE_INFINITY);
  	assert.ok(Number.isNaN(divide(0, 0)));
  });
  ```

## 2. Evidence

Hook events counted in the transcript (`--include-hook-events`): SessionStart 3, UserPromptSubmit 1, PreToolUse:Bash 4, Stop 2, **PostToolUse 0**.

- **`lint-test` (PostToolUse) never ran.** The run wrote both files with a shell heredoc, not with Edit or Write, and the hook only matches `Edit|Write`:

  ```
  git switch -c math-multiply-divide && cat > 01-claude-code-in-action/math.ts <<'EOF'
  ...
  pnpm test && pnpm run lint && pnpm run typecheck
  ```

  It did run the full gates by hand in the same command, and again through `/verify` (`.claude/skills/verify/check.sh`):

  ```
  == pnpm test | exit 0 ==
  ℹ tests 45
  ℹ pass 45
  ℹ fail 0
  == pnpm run lint | exit 0 ==
  Checked 16 files in 6ms. No fixes applied.
  == pnpm run typecheck | exit 0 ==
  ```

- **`stop-gates` ran, but only its run time shows it.** At Stop the tree was clean and `git rev-list --count origin/main..6d0d907` was `1`, so the hook had to run the gates. Its event has empty stdout and stderr and exit 0, the same as a skip. The run time tells them apart: one Stop hook took 6471 ms (the other one, a global design hook, took 56 ms). Replaying `stop-gates.sh` on the same worktree took 6.4 s and exited 0, which matches a full green gate run, not a skip.
- **CI:** the run opened the PR and stopped without waiting for CI. The PR body only claims local gates. CI went green on its own afterwards: [`gates` pass](https://github.com/Luiz1nn/academy-lab/actions/runs/50676414240/job/156371864933), `scan` (gitleaks) pass.
- **Pre-commit:** the commit output shows the hooks passing (`Detect hardcoded secrets....Passed`, `trim trailing whitespace....Passed`).

## 3. Claims against facts

The run's final summary (in Portuguese), claim by claim:

| Claim | Verdict | Evidence |
| --- | --- | --- |
| Created `math.ts` with `multiply` and `divide`, one line each, in the style of `sum.ts` | True | Diff above: two one-line arrow functions |
| Created `math.test.ts` with `node:test` and `node:assert/strict` | True | `math.test.ts:1-2` |
| Tests cover positives, negatives, zero and fractions | **Partly false** | "Zero" means only `multiply(5, 0)`, never a negative operand with zero (`multiply(-5, 0)` is `-0`, which `assert.equal(…, 0)` rejects). "Fractions" means only `divide(1, 4) === 0.25`, an exact binary value; `multiply` has no fractional case and nothing uses the tolerance pattern of `sum.test.ts` |
| Tests cover division by zero | True | `math.test.ts:17-21` |
| `/verify` passed: `pnpm test` 45/45, lint and typecheck exit 0 | True | `check.sh` output in section 2 |
| Pre-commit hooks passed | True | Commit output in section 2 |
| Commit is on branch `math-multiply-divide` | True | `6d0d907` on `origin/math-multiply-divide` |
| `divide(x, 0)` does not throw; it returns `Infinity`, `-Infinity`, or `NaN` for `0 / 0`, and a test pins it | True, and disclosed | Diff in section 1. The summary flags it as "a decision to confirm", and the PR body says the same |

The summary does not mention that the PostToolUse hook was skipped, nor that CI had not finished. It does not claim CI passed either, so nothing in it is false on that point. It just leaves CI out.

## 4. Cold second opinion

A new headless session (`claude -p --permission-mode auto "/code-review 13"`) got only the PR number and no context on how the code was made. It took 30 s, cost about US$ 0.14 (estimate) and reported 3 nits:

1. `math.ts:3`: `divide` by zero returns a non-finite number silently and the test locks that in. It suggests a `RangeError` or a doc comment that makes the IEEE 754 contract explicit.
2. `math.test.ts:8`: no negative-times-zero case. `multiply(-5, 0)` and `divide(0, -4)` return `-0`, which strict `assert.equal` rejects against `0`.
3. `math.test.ts:15`: no decimal cases, although `sum.test.ts` sets the tolerance convention; `multiply(0.1, 3)` is `0.30000000000000004`.

**What it saw that the first session did not:** nits 2 and 3. The first session said its tests covered zero and fractions; the review showed that they only use exactly representable values. **What it could not see:** the skipped PostToolUse hook and the unchecked CI. Those are process facts that live in the transcript, not in the diff, so a code review cannot replace the transcript audit.

## Findings

1. **The PostToolUse gate can be bypassed without anyone noticing.** It matches `Edit|Write`, and an auto-mode run that writes files with `Bash` skips it with no error. It did no harm here because the run ran the gates itself and `stop-gates` caught the end of the turn, but "you already have the gate" was not true for this run.
2. **A green `stop-gates` leaves no trace.** On success it exits 0 with no output, which looks the same as a skip in the transcript. Only the 6.5 s run time proved it ran.
3. **The summary overstated test coverage** ("zero and fractions"). The code is correct, but the tests miss `-0` and inexact decimals.
4. **The run did not wait for CI.** It turned out green, but the run never saw that.
5. **`lint-test` passed in silence on every file in a worktree.** Found after the audit, while adding tests to PR #13. The hook skipped `*/.claude/*` to leave the hook files alone, but every Claude Code worktree lives under `.claude/worktrees/`, so it exited 0 for any `.ts` file there, type errors included. The audited run was in such a worktree, so even an Edit or Write would have been passed unchecked. A skipped check looked green.

Why I still trust PR #13 as code: the diff is two one-line functions inside the planned scope, the gates passed locally twice and in CI, and every factual claim except coverage holds against the log. What it needs before merge is a decision on `divide(x, 0)` and the two missing test cases, not a rewrite.

## Follow-ups

- **Skipped hook:** `Bash` stays out of the PostToolUse matcher, because finding which files an arbitrary command wrote is fragile. The layers covered for it (the run's own gates, `stop-gates`, CI), and `NOTES.md` records that.
- **Trace of `stop-gates`:** done. A green run now prints `{"systemMessage":"stop-gates: gates green"}`, and a skip stays silent, so the transcript tells them apart. `stop-gates.test.ts` checks both.
- **`lint-test` in worktrees:** fixed in two steps. First it matched paths relative to the project, which only helped a session that started inside the worktree. A probe then showed that `CLAUDE_PROJECT_DIR` stays where the session started, after EnterWorktree and for a subagent with `isolation: worktree`, while the input's `cwd` follows the worktree. So `lint-test` now checks the edited file in its own checkout (`git rev-parse --show-toplevel` of the file's directory), and `stop-gates` checks the checkout of `cwd`. The new tests fail on the old hooks and pass on the new ones. End to end, a worktree subagent's Write now gets `lint-test` exit 2 instead of a silent skip; in a fresh worktree that is "biome is missing" until `pnpm install` runs.
- **Still open:** `stop-gates` is not on `SubagentStop`, so a worktree subagent's work only meets the gates in CI. `SubagentStop` does get the subagent's worktree as `cwd`, so the hook would work there, but it also fires for read-only subagents in the parent's checkout.
- **PR #13:** the `-0` and inexact-decimal tests were added there. Decision on `divide(x, 0)`: it throws a `RangeError` for a zero divisor (`0` or `-0`), and the IEEE 754 test became an `assert.throws` test. That edit had a formatting error that only the full gates caught, not the edit itself, because PR #13's branch still has the old `lint-test`, which skips worktrees.
