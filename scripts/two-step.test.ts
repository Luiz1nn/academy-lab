// Runs scripts/two-step.sh against a fake `claude` on PATH: no network, no cost, no real key.
// It runs on a copy in a temp dir, so it never touches the real dist/labels.json.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type TestContext, test } from "node:test";

const root = join(import.meta.dirname, "..");
const fixture = "01-claude-code-in-action/fixtures/issues.json";
const issues: { number: number }[] = JSON.parse(
	readFileSync(join(root, fixture), "utf8"),
);
const labels = issues.map(({ number }) => ({ number, label: "bug" }));
const planned = { is_error: false, session_id: "session-1", result: "1 bug" };
const executed = { ...planned, total_cost_usd: 0.02 };

// The fake claude records the arguments and stdin of each step. Step 2 (--resume) also writes the labels file.
function twoStep(
	t: TestContext,
	{
		plan = planned as object,
		execute = executed as object,
		file = labels as unknown,
		stale = false,
	} = {},
) {
	const dir = mkdtempSync(join(tmpdir(), "two-step-"));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	const path = (name: string) => join(dir, name);
	for (const name of ["scripts/two-step.sh", "scripts/api-key.sh", fixture]) {
		cpSync(join(root, name), path(name));
	}
	// No dist/ by default, as in a fresh clone: it is in .gitignore.
	if (stale) {
		mkdirSync(path("dist"));
		writeFileSync(path("dist/labels.json"), JSON.stringify(labels));
	}
	writeFileSync(path("response1"), JSON.stringify(plan));
	writeFileSync(path("response2"), JSON.stringify(execute));
	if (file) writeFileSync(path("labels"), JSON.stringify(file));
	writeFileSync(
		path("claude"),
		`#!/usr/bin/env bash
step=1; for arg in "$@"; do [ "$arg" = --resume ] && step=2; done
printf '%s\\n' "$@" > "${dir}/args$step"
cat > "${dir}/stdin$step"
[ $step = 2 ] && [ -f "${dir}/labels" ] && cp "${dir}/labels" dist/labels.json
cat "${dir}/response$step"
! grep -q '"is_error":true' "${dir}/response$step"
`,
		{ mode: 0o755 },
	);
	const run = spawnSync(path("scripts/two-step.sh"), {
		encoding: "utf8",
		env: {
			...process.env,
			PATH: `${dir}:${process.env.PATH}`,
			ANTHROPIC_API_KEY: "sk-test",
		},
	});
	const read = (name: string) => readFileSync(path(name), "utf8");
	const flags = (step: 1 | 2) => {
		const args = read(`args${step}`).split("\n");
		return (name: string) => args[args.indexOf(name) + 1];
	};
	return { ...run, read, flags, ranStep2: existsSync(path("args2")) };
}

test("the second call resumes the first session and gets no issues on stdin", (t) => {
	const run = twoStep(t);
	assert.equal(run.status, 0, run.stderr);
	assert.equal(run.flags(2)("--resume"), "session-1");
	assert.deepEqual(JSON.parse(run.read("stdin1")), issues);
	assert.equal(run.read("stdin2"), "");
	assert.deepEqual(JSON.parse(run.read("dist/labels.json")), labels);
	assert.match(run.stderr, /cost \$0\.0200/);
});

test("both calls have a budget cap, and only the second one can write", (t) => {
	const run = twoStep(t);
	assert.equal(run.flags(1)("--max-budget-usd"), "0.10");
	assert.equal(run.flags(2)("--max-budget-usd"), "0.10");
	assert.equal(run.flags(1)("--tools"), "");
	assert.equal(run.flags(2)("--tools"), "Edit");
	assert.equal(run.flags(2)("--permission-mode"), "acceptEdits");
	for (const step of ["args1", "args2"]) {
		const args = run.read(step).split("\n");
		assert.ok(args.includes("--bare"));
		assert.ok(!args.includes("--no-session-persistence"));
	}
});

test("stops before the second call when planning fails", (t) => {
	const run = twoStep(t, {
		plan: { is_error: true, subtype: "error_max_budget_usd" },
	});
	assert.equal(run.status, 1);
	assert.match(run.stderr, /error_max_budget_usd/);
	assert.equal(run.ranStep2, false);
});

test("fails when execution fails", (t) => {
	const run = twoStep(t, { execute: { is_error: true, result: "refused" } });
	assert.equal(run.status, 1);
	assert.match(run.stderr, /refused/);
});

test("fails when claude wrote no file, even if an old one exists", (t) => {
	const run = twoStep(t, { file: null, stale: true });
	assert.equal(run.status, 1);
	assert.match(run.stderr, /labels\.json is missing/);
});

test("fails when an issue has no label or an invalid one", (t) => {
	assert.equal(twoStep(t, { file: labels.slice(1) }).status, 1);
	const invalid = [{ ...labels[0], label: "urgent" }, ...labels.slice(1)];
	assert.equal(twoStep(t, { file: invalid }).status, 1);
});
