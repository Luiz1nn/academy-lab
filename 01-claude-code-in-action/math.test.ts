import assert from "node:assert/strict";
import { test } from "node:test";
import { divide, multiply } from "./math.ts";

test("multiply multiplies two numbers", () => {
	assert.equal(multiply(3, 4), 12);
	assert.equal(multiply(-3, 4), -12);
	assert.equal(multiply(5, 0), 0);
});

test("divide divides two numbers", () => {
	assert.equal(divide(12, 4), 3);
	assert.equal(divide(-12, 4), -3);
	assert.equal(divide(1, 4), 0.25);
});

test("divide by zero follows IEEE 754", () => {
	assert.equal(divide(1, 0), Number.POSITIVE_INFINITY);
	assert.equal(divide(-1, 0), Number.NEGATIVE_INFINITY);
	assert.ok(Number.isNaN(divide(0, 0)));
});

test("a negative operand with zero gives -0", () => {
	// assert.equal is Object.is, so -0 and 0 are different values here.
	assert.equal(multiply(-5, 0), -0);
	assert.equal(divide(0, -4), -0);
});

test("multiply and divide handle decimals within floating-point error", () => {
	// Same tolerance as sum.test.ts: 0.1 * 3 is 0.30000000000000004.
	const tolerance = 1e-9;
	assert.ok(Math.abs(multiply(0.1, 3) - 0.3) < tolerance);
	assert.ok(Math.abs(divide(0.3, 0.1) - 3) < tolerance);
});
