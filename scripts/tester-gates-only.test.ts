import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const hook = new URL("./tester-gates-only.sh", import.meta.url).pathname;
const run = (command: string) =>
	spawnSync(hook, { input: JSON.stringify({ tool_input: { command } }) })
		.status;

for (const cmd of ["pnpm test", "pnpm run lint", "pnpm run typecheck"]) {
	test(`allows: ${cmd}`, () => assert.equal(run(cmd), 0));
}

for (const cmd of [
	"pnpm test && rm sum.ts",
	"pnpm test; touch x",
	"pnpm test > out.txt",
	"pnpm test -- --test-update-snapshots",
	"pnpm run lint --write",
	"pnpm exec biome check --write .",
	"pnpm add left-pad",
	"npm test",
	"node --test",
	"git status",
	"cat CLAUDE.md",
	"",
]) {
	test(`blocks: ${JSON.stringify(cmd)}`, () => assert.equal(run(cmd), 2));
}

test("fails closed on unreadable input", () => {
	assert.equal(spawnSync(hook, { input: "not json" }).status, 2);
});
