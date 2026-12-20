import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type TestContext, test } from "node:test";

const realHook = new URL("./stop-gates.sh", import.meta.url).pathname;

// A temp repo with a fake check.sh: the real one runs `pnpm test`, which would run this file again, forever.
const run = (
	t: TestContext,
	{
		dirty = true,
		ahead = false,
		gates = 0,
		input = '{"stop_hook_active":false}',
		// The session started elsewhere and entered this checkout: CLAUDE_PROJECT_DIR is another directory,
		// and only the input's cwd (here a subdirectory) points into the checkout.
		elsewhere = false,
	},
) => {
	const dir = mkdtempSync(join(tmpdir(), "stop-gates-"));
	t.after(() => rmSync(dir, { recursive: true }));
	const git = (...args: string[]) => execFileSync("git", ["-C", dir, ...args]);
	const commit = () =>
		git(
			...["-c", "user.name=t", "-c", "user.email=t@example.invalid"],
			...["-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null"],
			...["commit", "-q", "--allow-empty", "-m", "x"],
		);
	git("init", "-q");
	commit();
	git("update-ref", "refs/remotes/origin/main", "HEAD");
	if (ahead) commit();
	// A copy of the hook in a temp plugin, so it finds the fake check.sh the way it finds the real one.
	const plugin = mkdtempSync(join(tmpdir(), "stop-gates-plugin-"));
	t.after(() => rmSync(plugin, { recursive: true }));
	const hook = join(plugin, "scripts/stop-gates.sh");
	mkdirSync(join(plugin, "scripts"));
	copyFileSync(realHook, hook);
	const verify = join(plugin, "skills/verify");
	mkdirSync(verify, { recursive: true });
	// It writes `ran` in its working directory, so `ran` also proves the gates ran at the checkout root.
	writeFileSync(
		join(verify, "check.sh"),
		`#!/bin/sh\ntouch ran\necho "ENOENT: No such file or directory"\nexit ${gates}\n`,
		{ mode: 0o755 },
	);
	if (dirty) writeFileSync(join(dir, "sum.ts"), "");
	let projectDir = dir;
	if (elsewhere) {
		projectDir = mkdtempSync(join(tmpdir(), "stop-gates-start-"));
		t.after(() => rmSync(projectDir, { recursive: true }));
		const cwd = join(dir, "sub");
		mkdirSync(cwd);
		input = JSON.stringify({ ...JSON.parse(input), cwd });
	}
	const { status, stdout, stderr } = spawnSync(hook, {
		input,
		encoding: "utf8",
		env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir },
	});
	return { status, stdout, stderr, ran: existsSync(join(dir, "ran")) };
};

// Claude Code ignores exit 2 on Stop when stderr contains "No such file", so the block must be JSON on stdout.
test("blocks with JSON when the gate output says No such file", (t) => {
	const r = run(t, { gates: 1 });
	assert.equal(r.status, 0);
	assert.equal(r.stderr, "");
	const { decision, reason } = JSON.parse(r.stdout);
	assert.equal(decision, "block");
	assert.match(reason, /ENOENT: No such file or directory/);
});

test("blocks on a clean tree with commits that are not in origin/main", (t) => {
	const r = run(t, { dirty: false, ahead: true, gates: 1 });
	assert.equal(JSON.parse(r.stdout).decision, "block");
});

test("allows when the gates are green", (t) => {
	const r = run(t, {});
	assert.equal(r.status, 0);
	assert.equal(r.ran, true);
	const output = JSON.parse(r.stdout);
	assert.equal(output.decision, undefined);
	assert.equal(output.systemMessage, "stop-gates: gates green");
});

test("runs the gates in the checkout of the input's cwd, not in CLAUDE_PROJECT_DIR", (t) => {
	const r = run(t, { elsewhere: true, gates: 1 });
	assert.equal(r.ran, true);
	assert.equal(JSON.parse(r.stdout).decision, "block");
});

test("skips the gates silently when there are no changes", (t) => {
	const r = run(t, { dirty: false, gates: 1 });
	assert.equal(r.status, 0);
	assert.equal(r.ran, false);
	assert.equal(r.stdout, "");
});

test("stops blocking and warns the user when still red after a retry", (t) => {
	const r = run(t, { gates: 1, input: '{"stop_hook_active":true}' });
	assert.equal(r.status, 0);
	assert.equal(r.ran, true);
	const output = JSON.parse(r.stdout);
	assert.equal(output.decision, undefined);
	assert.match(output.systemMessage, /still red/);
});

test("reports unreadable input without blocking", (t) => {
	const r = run(t, { input: "not json" });
	assert.equal(r.status, 1);
	assert.match(r.stderr, /nothing was checked/);
});
