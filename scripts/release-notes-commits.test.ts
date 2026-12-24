import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type TestContext, test } from "node:test";

const script = join(
	import.meta.dirname,
	"../.claude/skills/release-notes/commits.sh",
);

function repo(t: TestContext) {
	const cwd = mkdtempSync(join(tmpdir(), "release-notes-"));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	const env = {
		PATH: process.env.PATH,
		GIT_CONFIG_GLOBAL: "/dev/null",
		GIT_CONFIG_SYSTEM: "/dev/null",
		GIT_AUTHOR_NAME: "t",
		GIT_AUTHOR_EMAIL: "t@example.com",
		GIT_COMMITTER_NAME: "t",
		GIT_COMMITTER_EMAIL: "t@example.com",
	};
	const git = (...args: string[]) =>
		execFileSync("git", args, { cwd, env, encoding: "utf8" });
	const commit = (subject: string) =>
		git("commit", "-q", "--allow-empty", "-m", subject);
	// Returns the tag names and the commit subjects the script prints.
	const run = () => {
		const out = execFileSync(script, { cwd, env, encoding: "utf8" });
		const [tags, commits] = out
			.split(/^## .*$/m)
			.slice(1)
			.map((section) => section.split("\n").filter(Boolean));
		return { tags, commits: commits.map((line) => line.replace(/^\S+ /, "")) };
	};
	git("init", "-q", "-b", "main");
	return { git, commit, run };
}

test("lists every commit when there is no tag", (t) => {
	const { commit, run } = repo(t);
	commit("base");
	commit("A");
	assert.deepEqual(run(), { tags: [], commits: ["A", "base"] });
});

test("lists no commit when HEAD is tagged", (t) => {
	const { git, commit, run } = repo(t);
	commit("base");
	git("tag", "v1.0.0");
	assert.deepEqual(run(), { tags: ["v1.0.0"], commits: [] });
});

test("ignores a tag on an unmerged branch", (t) => {
	const { git, commit, run } = repo(t);
	commit("base");
	git("tag", "v1.0.0");
	commit("A");
	commit("B");
	git("checkout", "-q", "-b", "side");
	commit("rc");
	git("tag", "v1.1.0-rc1");
	git("checkout", "-q", "main");
	commit("C");
	assert.deepEqual(run(), { tags: ["v1.0.0"], commits: ["C", "B", "A"] });
});
