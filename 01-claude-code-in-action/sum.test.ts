import assert from "node:assert/strict";
import { test } from "node:test";
import { sum } from "./sum.ts";

test("sum adds two numbers", () => {
	assert.equal(sum(1, 2), 3);
});
