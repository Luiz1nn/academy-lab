import assert from "node:assert/strict";
import { test } from "node:test";
import { sum } from "./sum.ts";

test("sum adds two numbers", () => {
	assert.equal(sum(1, 2), 3);
});

test("sum handles negative numbers", () => {
	assert.equal(sum(-1, -2), -3);
	assert.equal(sum(-5, 2), -3);
});

test("sum handles decimals within floating-point error", () => {
	// 0.1 + 0.2 is 0.30000000000000004, so an exact comparison would fail.
	// Number.EPSILON is too strict here: the error grows with the numbers.
	const tolerance = 1e-9;
	assert.ok(Math.abs(sum(0.1, 0.2) - 0.3) < tolerance);
	assert.ok(Math.abs(sum(100.1, 200.2) - 300.3) < tolerance);
});
