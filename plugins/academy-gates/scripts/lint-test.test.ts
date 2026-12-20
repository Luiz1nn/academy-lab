import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type TestContext, test } from "node:test";

const hook = new URL("./lint-test.sh", import.meta.url).pathname;

// A main checkout with a real git worktree under .claude/worktrees/wt, and no node_modules anywhere:
// a file the hook checks fails on the missing biome, and a file it skips exits 0.
const setup = (t: TestContext) => {
	const main = mkdtempSync(join(tmpdir(), "lint-test-"));
	t.after(() => rmSync(main, { recursive: true }));
	const git = (...args: string[]) => execFileSync("git", ["-C", main, ...args]);
	git("init", "-q");
	git(
		...["-c", "user.name=t", "-c", "user.email=t@example.invalid"],
		...["-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null"],
		...["commit", "-q", "--allow-empty", "-m", "x"],
	);
	const wt = join(main, ".claude/worktrees/wt");
	git("worktree", "add", "-q", wt);
	return { main, wt };
};

// CLAUDE_PROJECT_DIR is where the session started; the file can be in another checkout.
const run = (projectDir: string, file: string) => {
	mkdirSync(join(file, ".."), { recursive: true });
	return spawnSync(hook, {
		input: JSON.stringify({ tool_input: { file_path: file } }),
		encoding: "utf8",
		env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir },
	});
};

test("checks a worktree file when the session started in the main checkout", (t) => {
	const { main, wt } = setup(t);
	const r = run(main, join(wt, "01-claude-code-in-action/math.ts"));
	assert.equal(r.status, 2);
	assert.match(r.stderr, /biome is missing/);
});

test("checks a worktree file when the session started in the worktree", (t) => {
	const { wt } = setup(t);
	const r = run(wt, join(wt, "01-claude-code-in-action/math.ts"));
	assert.equal(r.status, 2);
	assert.match(r.stderr, /biome is missing/);
});

test("skips .ts files in a checkout's own .claude folder", (t) => {
	const { main, wt } = setup(t);
	assert.equal(run(main, join(main, ".claude/hooks/x.test.ts")).status, 0);
	assert.equal(run(main, join(wt, ".claude/hooks/x.test.ts")).status, 0);
});

test("skips .ts files in node_modules", (t) => {
	const { main } = setup(t);
	assert.equal(run(main, join(main, "node_modules/pkg/index.ts")).status, 0);
});
