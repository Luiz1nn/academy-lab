import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { realpathSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const hook = new URL("./tester-tests-only.sh", import.meta.url).pathname;
const root = realpathSync(new URL("..", import.meta.url).pathname);
const run = (file_path: string | undefined, cwd = root) =>
	spawnSync(hook, {
		input: JSON.stringify({ cwd, tool_input: { file_path } }),
		env: { ...process.env, CLAUDE_PROJECT_DIR: root },
	}).status;

for (const file of [
	join(root, "01-claude-code-in-action/math.test.ts"),
	join(root, "01-claude-code-in-action/clamp.test.ts"),
	"01-claude-code-in-action/sum.test.ts",
]) {
	test(`allows: ${file}`, () => assert.equal(run(file), 0));
}

test("allows a relative test path from a subfolder cwd", () => {
	assert.equal(run("math.test.ts", join(root, "01-claude-code-in-action")), 0);
});

for (const file of [
	join(root, "01-claude-code-in-action/math.ts"),
	"01-claude-code-in-action/math.ts",
	join(root, "01-claude-code-in-action/math.test.ts.bak"),
	join(root, "CLAUDE.md"),
	join(root, ".claude/agents/tester.md"),
	join(root, "node_modules/x/y.test.ts"),
	join(root, "../outside.test.ts"),
	"/tmp/x.test.ts",
	"",
	undefined,
]) {
	test(`blocks: ${JSON.stringify(file)}`, () => assert.equal(run(file), 2));
}

test("blocks a *.test.ts symlink inside the repo that points at production code", () => {
	const dir = join(root, "01-claude-code-in-action");
	const link = join(dir, `evil-${process.pid}.test.ts`);
	symlinkSync(join(dir, "math.ts"), link);
	try {
		assert.equal(run(link), 2);
	} finally {
		rmSync(link);
	}
});

test("blocks a dangling *.test.ts symlink inside the repo", () => {
	const dir = join(root, "01-claude-code-in-action");
	const link = join(dir, `dangling-${process.pid}.test.ts`);
	symlinkSync(join(dir, "does-not-exist.ts"), link);
	try {
		assert.equal(run(link), 2);
	} finally {
		rmSync(link);
	}
});

test("fails closed on unreadable input", () => {
	assert.equal(spawnSync(hook, { input: "not json" }).status, 2);
});
