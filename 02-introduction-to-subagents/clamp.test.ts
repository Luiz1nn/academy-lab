import assert from "node:assert/strict";
import { test } from "node:test";
import { clamp } from "./clamp.ts";

test("clamp returns the value when it is inside the range", () => {
	assert.equal(clamp(5, 0, 10), 5);
	assert.equal(clamp(-3, -10, 10), -3);
	assert.equal(clamp(0.5, 0, 1), 0.5);
});

test("clamp returns min when the value is below the range", () => {
	assert.equal(clamp(-1, 0, 10), 0);
	assert.equal(clamp(-100, -10, 10), -10);
});

test("clamp returns max when the value is above the range", () => {
	assert.equal(clamp(11, 0, 10), 10);
	assert.equal(clamp(100, -10, 10), 10);
});

test("clamp keeps a value equal to a bound unchanged (bounds are inclusive)", () => {
	assert.equal(clamp(0, 0, 10), 0);
	assert.equal(clamp(10, 0, 10), 10);
	assert.equal(clamp(-10, -10, 10), -10);
});

test("clamp returns the only number when min equals max", () => {
	assert.equal(clamp(7, 5, 5), 5);
	assert.equal(clamp(-7, 5, 5), 5);
	assert.equal(clamp(5, 5, 5), 5);
	assert.equal(clamp(0, 0, 0), 0);
});

test("clamp throws a RangeError when min is greater than max", () => {
	const swappedRange = {
		name: "RangeError",
		message: /min must not be greater than max/,
	};
	assert.throws(() => clamp(5, 10, 0), swappedRange);
	assert.throws(() => clamp(-5, 1, 0), swappedRange);
	assert.throws(() => clamp(0.5, 0.5 + 1e-9, 0.5), swappedRange);
});

test("clamp throws for a swapped range whatever the value is", () => {
	const swappedRange = {
		name: "RangeError",
		message: /min must not be greater than max/,
	};
	// Values below, inside and above the (swapped) bounds must all throw.
	assert.throws(() => clamp(-100, 10, 0), swappedRange);
	assert.throws(() => clamp(5, 10, 0), swappedRange);
	assert.throws(() => clamp(100, 10, 0), swappedRange);
	assert.throws(() => clamp(Number.NaN, 10, 0), swappedRange);
});

test("clamp allows -Infinity as min and Infinity as max to leave that side unbounded", () => {
	assert.equal(clamp(-1e300, -Infinity, 0), -1e300);
	assert.equal(clamp(-Infinity, -Infinity, 0), -Infinity);
	assert.equal(clamp(1e300, 0, Infinity), 1e300);
	assert.equal(clamp(Infinity, 0, Infinity), Infinity);
	assert.equal(clamp(-Infinity, 0, Infinity), 0);
	assert.equal(clamp(Infinity, -Infinity, 10), 10);
	assert.equal(clamp(-Infinity, -Infinity, Infinity), -Infinity);
});

test("clamp returns NaN for a NaN argument, unless min is greater than max", () => {
	assert.equal(clamp(Number.NaN, 0, 10), Number.NaN);
	assert.equal(clamp(5, Number.NaN, 10), Number.NaN);
	assert.equal(clamp(5, 0, Number.NaN), Number.NaN);
	assert.equal(clamp(Number.NaN, Number.NaN, Number.NaN), Number.NaN);
});
