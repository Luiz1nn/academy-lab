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
