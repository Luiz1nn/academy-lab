import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const hook = new URL("./block-force-push.sh", import.meta.url).pathname;
const run = (command: string) =>
	spawnSync(hook, { input: JSON.stringify({ tool_input: { command } }) })
		.status;

for (const cmd of [
	"git push --force",
	"git push origin main --force-with-lease",
	"git push --force-if-includes",
	"git push -f origin main",
	"git push -uf origin main",
	"git push origin +main",
	"git -C /tmp/repo push --force",
	"pnpm test && git push origin main -f",
	"git push --mirror",
	"git push \\\n--force origin main",
]) {
	test(`blocks: ${cmd}`, () => assert.equal(run(cmd), 2));
}

for (const cmd of [
	"git push",
	"git push -u origin hook-block-force-push",
	"git push --follow-tags",
	"git push origin --delete old-branch",
	"git commit -m 'fix force'",
	"git log --oneline",
]) {
	test(`allows: ${cmd}`, () => assert.equal(run(cmd), 0));
}

test("fails closed on unreadable input", () => {
	assert.equal(spawnSync(hook, { input: "not json" }).status, 2);
});
