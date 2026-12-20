export const multiply = (a: number, b: number): number => a * b;

export const divide = (a: number, b: number): number => {
	// b === 0 is also true for -0.
	if (b === 0) throw new RangeError("divide: the divisor must not be zero");
	return a / b;
};
