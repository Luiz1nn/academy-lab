---
name: verify
description: Use before saying work is done, fixed, finished or passing, before committing, and before opening a pull request, or when the user asks "can you verify?" or "is it ready?". Runs the test, lint and typecheck gates, reads the diff against main, and reports pass or fail with evidence. Catches weakened tests that stay green.
allowed-tools: Bash("${CLAUDE_SKILL_DIR}/check.sh") Bash(git diff *) Bash(git status *)
---

# Verify

Do not claim the work is done until this report exists.

## 1. Gates

Run `${CLAUDE_SKILL_DIR}/check.sh`. It runs `pnpm test`, `pnpm run lint` and `pnpm run typecheck`, and prints the exit code and the last lines of each. Never retry a failing gate to get a green run, and never skip one.

## 2. Weakened tests

Green gates prove nothing if a test got weaker. Read `git diff main...HEAD`, plus `git diff HEAD` for uncommitted changes. In every `*.test.ts` hunk, look for:

- an assertion removed, or replaced by a weaker one (`assert.equal(sum(1, 2), 3)` becoming `assert.ok(true)`, `assert.ok(x)` instead of an exact value)
- `test.skip`, `it.skip`, `.todo`, `.only`, or a commented-out test or assertion
- an expected value changed with no matching change in the code under test, or a test deleted
- a `catch` that swallows a failure, or a mock that replaces the behavior under test

If an expectation changed and the code changed with it, say whether the change matches the intent. If you cannot tell, report it as suspect.

## 3. Report

Use exactly this format and do not add prose before it:

```
VERIFY: PASS | FAIL

Gates
- test: exit <code> | <one line of evidence from the output>
- lint: exit <code> | <one line of evidence>
- typecheck: exit <code> | <one line of evidence>

Weakened tests
- none found (<n> test files in the diff read)
  or
- <file>:<line> | <what was weakened> | <diff line>

Next: <fix needed, or "ready to commit/open the PR">
```

The result is FAIL if any gate has a non-zero exit code or any weakened test was found.
