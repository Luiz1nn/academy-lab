import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type TestContext, test } from "node:test";

const hook = new URL("./lint-test.sh", import.meta.url).pathname;

// The project sits under .claude/worktrees/, like a Claude Code worktree, and has no node_modules:
// a file the hook checks fails on the missing biome, and a file it skips exits 0.
const run = (t: TestContext, file: string) => {
	const root = mkdtempSync(join(tmpdir(), "lint-test-"));
	t.after(() => rmSync(root, { recursive: true }));
	const project = join(root, ".claude/worktrees/wt");
	mkdirSync(project, { recursive: true });
	return spawnSync(hook, {
		input: JSON.stringify({ tool_input: { file_path: join(project, file) } }),
		encoding: "utf8",
		env: { ...process.env, CLAUDE_PROJECT_DIR: project },
	});
};

test("checks a .ts file inside a worktree under .claude/worktrees/", (t) => {
	const r = run(t, "01-claude-code-in-action/math.ts");
	assert.equal(r.status, 2);
	assert.match(r.stderr, /biome is missing/);
});

test("skips .ts files in the project's own .claude folder", (t) => {
	assert.equal(run(t, ".claude/hooks/stop-gates.test.ts").status, 0);
});

test("skips .ts files in node_modules", (t) => {
	assert.equal(run(t, "node_modules/pkg/index.ts").status, 0);
});
