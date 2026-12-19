// Runs scripts/triage.sh against a fake `claude` on PATH: no network and no cost.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
	chmodSync,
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
// The fake claude records its arguments and prints the canned response.
writeFileSync(
	join(dir, "claude"),
	`#!/usr/bin/env bash\nprintf '%s\\n' "$@" > "${dir}/args"\ncat "${dir}/response"\n`,
);
chmodSync(join(dir, "claude"), 0o755);

const item = (number: number) => ({
	number,
	label: "bug",
	priority: "high",
	summary: `Issue ${number}`,
});

function triage(response: object) {
	writeFileSync(join(dir, "response"), JSON.stringify(response));
	return spawnSync(join(root, "scripts/triage.sh"), {
		encoding: "utf8",
		env: { ...process.env, PATH: `${dir}:${process.env.PATH}` },
	});
}

test("valid output has exactly 10 validated items", () => {
	const run = triage({
		is_error: false,
		total_cost_usd: 0.01,
		structured_output: { triage: issues.map((issue) => item(issue.number)) },
	});
	assert.equal(run.status, 0, run.stderr);
	assert.equal(JSON.parse(run.stdout).length, 10);
});

test("claude is called with the schema, the budget cap and no tools", () => {
	const args = readFileSync(join(dir, "args"), "utf8").split("\n");
	assert.ok(args.includes("--json-schema"));
	assert.equal(args[args.indexOf("--max-budget-usd") + 1], "0.50");
	assert.equal(args[args.indexOf("--tools") + 1], "");
	assert.ok(!args.includes("--bare"));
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
	const run = triage({
		structured_output: { triage: issues.slice(1).map((i) => item(i.number)) },
	});
	assert.equal(run.status, 1);
	assert.match(run.stderr, /expected 10 items, got 9/);
});

test("fails on an invalid label", () => {
	const items = issues.map((issue) => item(issue.number));
	items[0] = { ...items[0], label: "urgent" } as ReturnType<typeof item>;
	const run = triage({ structured_output: { triage: items } });
	assert.equal(run.status, 1);
	assert.match(run.stderr, /invalid label/);
});
