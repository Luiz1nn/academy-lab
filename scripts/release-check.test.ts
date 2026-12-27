import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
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

const skill = join(
	import.meta.dirname,
	"../plugins/academy-release/skills/release",
);
const script = join(skill, "scripts/check.sh");

// A committed repo whose `pnpm test` exits with the given code.
function repo(t: TestContext, testExit = 0) {
	const cwd = mkdtempSync(join(tmpdir(), "release-check-"));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	const env = {
		PATH: process.env.PATH,
		HOME: process.env.HOME,
		GIT_CONFIG_GLOBAL: "/dev/null",
		GIT_CONFIG_SYSTEM: "/dev/null",
		GIT_AUTHOR_NAME: "t",
		GIT_AUTHOR_EMAIL: "t@example.com",
		GIT_COMMITTER_NAME: "t",
		GIT_COMMITTER_EMAIL: "t@example.com",
	};
	const git = (...args: string[]) =>
		execFileSync("git", args, { cwd, env, encoding: "utf8" });
	const write = (name: string, text: string) =>
		writeFileSync(join(cwd, name), text);
	const run = (from = cwd) =>
		spawnSync(script, { cwd: from, env, encoding: "utf8" });
	const command = `node -e "console.log('tests ran'); process.exit(${testExit})"`;
	write("package.json", JSON.stringify({ scripts: { test: command } }));
	git("init", "-q", "-b", "main");
	git("add", "-A");
	git("commit", "-q", "-m", "base");
	return { cwd, git, write, run };
}

test("passes on a clean tree with passing tests", (t) => {
	const { run } = repo(t);
	const { status, stdout } = run();
	assert.equal(status, 0, stdout);
	assert.match(stdout, /^check passed/);
});

test("fails on a modified file", (t) => {
	const { write, run } = repo(t);
	write("package.json", "{}");
	const { status, stdout } = run();
	assert.equal(status, 1);
	assert.match(stdout, /dirty\n M package\.json/);
});

test("fails on an untracked file, even when status hides them", (t) => {
	const { git, write, run } = repo(t);
	git("config", "status.showUntrackedFiles", "no");
	write("new.txt", "x");
	const { status, stdout } = run();
	assert.equal(status, 1);
	assert.match(stdout, /\?\? new\.txt/);
});

test("fails when the tests fail and prints their output", (t) => {
	const { run } = repo(t, 3);
	const { status, stdout } = run();
	assert.equal(status, 1);
	assert.match(stdout, /^check failed: pnpm test\n/);
	assert.match(stdout, /tests ran/);
});

test("runs the tests of the repository root from a subfolder", (t) => {
	const { cwd, git, run } = repo(t, 1);
	const sub = join(cwd, "sub");
	mkdirSync(sub);
	writeFileSync(join(sub, "package.json"), '{"scripts":{"test":"true"}}');
	git("add", "-A");
	git("commit", "-q", "-m", "sub");
	assert.equal(run(sub).status, 1);
});

// The skill reuses a script of release-notes, so a rename there must fail here.
test("every file SKILL.md points to exists", () => {
	const text = readFileSync(join(skill, "SKILL.md"), "utf8");
	const paths = [
		...text.matchAll(/\$\{CLAUDE_SKILL_DIR\}\/([^"]+)|\]\(([^)]+\.md)\)/g),
	].map((match) => match[1] ?? match[2]);
	assert.ok(paths.includes("../release-notes/commits.sh"));
	assert.ok(paths.includes("semver.md"));
	assert.ok(paths.includes("changelog-template.md"));
	for (const path of paths) assert.ok(existsSync(join(skill, path)), path);
});
