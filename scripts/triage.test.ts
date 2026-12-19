// Runs scripts/triage.sh against a fake `claude` on PATH: no network, no cost, no real key.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
	chmodSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const root = join(import.meta.dirname, "..");
const issues: { number: number }[] = JSON.parse(
	readFileSync(
		join(root, "01-claude-code-in-action/fixtures/issues.json"),
		"utf8",
	),
);

const dir = mkdtempSync(join(tmpdir(), "triage-"));
after(() => rmSync(dir, { recursive: true, force: true }));
// The fake claude records its arguments and the key it received, then prints the canned response.
writeFileSync(
	join(dir, "claude"),
	`#!/usr/bin/env bash
printf '%s\\n' "$@" > "${dir}/args"
printf '%s' "$ANTHROPIC_API_KEY" > "${dir}/key"
cat "${dir}/response"
`,
);
chmodSync(join(dir, "claude"), 0o755);

const item = (number: number) => ({
	number,
	label: "bug",
	priority: "high",
	summary: `Issue ${number}`,
});
const allItems = () => issues.map((issue) => item(issue.number));
const valid = { is_error: false, structured_output: { triage: allItems() } };

// Defaults keep the real .env and the real key out of every run.
function triage(
	response: object,
	env: Record<string, string> = {},
	args: string[] = [],
	cwd?: string,
) {
	writeFileSync(join(dir, "response"), JSON.stringify(response));
	return spawnSync(join(root, "scripts/triage.sh"), args, {
		encoding: "utf8",
		cwd,
		env: {
			...process.env,
			PATH: `${dir}:${process.env.PATH}`,
			ANTHROPIC_API_KEY: "sk-test",
			ENV_FILE: join(dir, "missing.env"),
			...env,
		},
	});
}

test("valid output has exactly 10 validated items", () => {
	const run = triage({ ...valid, total_cost_usd: 0.01 });
	assert.equal(run.status, 0, run.stderr);
	assert.equal(JSON.parse(run.stdout).length, 10);
});

test("claude is called with --bare, the schema, the budget cap and no tools", () => {
	const run = triage(valid);
	assert.equal(run.status, 0, run.stderr);
	const args = readFileSync(join(dir, "args"), "utf8").split("\n");
	assert.ok(args.includes("--bare"));
	assert.ok(args.includes("--json-schema"));
	assert.equal(args[args.indexOf("--max-budget-usd") + 1], "0.50");
	assert.equal(args[args.indexOf("--tools") + 1], "");
});

test("reads the key from the env file when the variable is not set", () => {
	const envFile = join(dir, "test.env");
	writeFileSync(envFile, 'OTHER=1\nANTHROPIC_API_KEY="sk-from-file"\n');
	const run = triage(valid, { ANTHROPIC_API_KEY: "", ENV_FILE: envFile });
	assert.equal(run.status, 0, run.stderr);
	assert.equal(readFileSync(join(dir, "key"), "utf8"), "sk-from-file");
});

test("fails with a clear message when there is no key", () => {
	const run = triage(valid, { ANTHROPIC_API_KEY: "" });
	assert.equal(run.status, 1);
	assert.match(run.stderr, /ANTHROPIC_API_KEY/);
});

test("fails when claude reports is_error", () => {
	const run = triage({ is_error: true, result: "refused" });
	assert.equal(run.status, 1);
	assert.match(run.stderr, /refused/);
});

test("fails when structured_output is missing", () => {
	const run = triage({ is_error: false, result: "plain text" });
	assert.equal(run.status, 1);
	assert.match(run.stderr, /structured_output\.triage is missing/);
});

test("fails when the item count is wrong", () => {
	const run = triage({ structured_output: { triage: allItems().slice(1) } });
	assert.equal(run.status, 1);
	assert.match(run.stderr, /expected 10 items, got 9/);
});

test("fails on an invalid label", () => {
	const items = allItems();
	items[0] = { ...items[0], label: "urgent" };
	const run = triage({ structured_output: { triage: items } });
	assert.equal(run.status, 1);
	assert.match(run.stderr, /invalid label/);
});

test("resolves a relative issues path from the caller's directory", () => {
	const sub = join(dir, "sub");
	mkdirSync(sub, { recursive: true });
	writeFileSync(join(sub, "my.json"), JSON.stringify(issues));
	const run = triage(valid, {}, ["my.json"], sub);
	assert.equal(run.status, 0, run.stderr);
	assert.equal(JSON.parse(run.stdout).length, 10);
});

test("fails with a clear message when the issues file is invalid", () => {
	writeFileSync(join(dir, "bad.json"), "not json");
	const run = triage(valid, {}, [join(dir, "bad.json")]);
	assert.equal(run.status, 1);
	assert.match(run.stderr, /cannot read issues file/);
});
