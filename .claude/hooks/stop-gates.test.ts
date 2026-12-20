import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
	appendFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type TestContext, test } from "node:test";

const hook = new URL("./stop-gates.sh", import.meta.url).pathname;

// A temp repo with a fake check.sh: the real one runs `pnpm test`, which would run this file again, forever.
const run = (
	t: TestContext,
	{ dirty = true, gates = 0, input = '{"stop_hook_active":false}' },
) => {
	const dir = mkdtempSync(join(tmpdir(), "stop-gates-"));
	t.after(() => rmSync(dir, { recursive: true }));
	execFileSync("git", ["init", "-q", dir]);
	appendFileSync(join(dir, ".git/info/exclude"), "\n.claude\n");
	const verify = join(dir, ".claude/skills/verify");
	mkdirSync(verify, { recursive: true });
	writeFileSync(
		join(verify, "check.sh"),
		`#!/bin/sh\ntouch .claude/ran\necho "gate output"\nexit ${gates}\n`,
		{ mode: 0o755 },
	);
	if (dirty) writeFileSync(join(dir, "sum.ts"), "");
	const { status, stdout, stderr } = spawnSync(hook, {
		input,
		encoding: "utf8",
		env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
	});
	return { status, stdout, stderr, ran: existsSync(join(dir, ".claude/ran")) };
};

test("blocks with the gate output when the gates are red", (t) => {
	const r = run(t, { gates: 1 });
	assert.equal(r.status, 2);
	assert.match(r.stderr, /gate output/);
});

test("allows when the gates are green", (t) => {
	const r = run(t, {});
	assert.equal(r.status, 0);
	assert.equal(r.ran, true);
});

test("skips the gates when there are no changes", (t) => {
	const r = run(t, { dirty: false, gates: 1 });
	assert.equal(r.status, 0);
	assert.equal(r.ran, false);
});

test("stops blocking and warns the user when still red after a retry", (t) => {
	const r = run(t, { gates: 1, input: '{"stop_hook_active":true}' });
	assert.equal(r.status, 0);
	assert.equal(r.ran, true);
	assert.match(JSON.parse(r.stdout).systemMessage, /still red/);
});

test("reports unreadable input without blocking", (t) => {
	const r = run(t, { input: "not json" });
	assert.equal(r.status, 1);
	assert.match(r.stderr, /nothing was checked/);
});
