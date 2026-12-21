import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const hook = new URL("./reviewer-readonly.sh", import.meta.url).pathname;
const run = (command: string) =>
	spawnSync(hook, { input: JSON.stringify({ tool_input: { command } }) })
		.status;

for (const cmd of [
	"git diff origin/main...HEAD",
	"git diff HEAD",
	"git status --porcelain",
	"git log --oneline origin/main..HEAD",
	"git log -1 --format='%h %ci' origin/main",
	"git show HEAD:CLAUDE.md",
	"git blame -L 10,20 sum.ts",
	"git status",
]) {
	test(`allows: ${cmd}`, () => assert.equal(run(cmd), 0));
}

for (const cmd of [
	"rm -rf 01-claude-code-in-action",
	"git commit -m 'fix'",
	"git checkout -- sum.ts",
	"git diff --output=sum.ts",
	"git diff --ext-diff HEAD",
	"git log -p --textconv -1",
	'git diff --ext""-diff HEAD',
	"git diff --outp''ut=sum.ts",
	"git diff HEAD~1 --outpu{t=pwned.ts,t=pwned.ts}",
	"git diff > patch.diff",
	"git diff && rm sum.ts",
	"git diff; touch x",
	"git log | tee x",
	"git show $(touch x)",
	"git show `touch x`",
	"git diff\ntouch x",
	"git -C /tmp diff",
	"git differ",
	"cat CLAUDE.md",
	"",
]) {
	test(`blocks: ${JSON.stringify(cmd)}`, () => assert.equal(run(cmd), 2));
}

test("fails closed on unreadable input", () => {
	assert.equal(spawnSync(hook, { input: "not json" }).status, 2);
});
