// Limits value to the range [min, max]; both bounds are inclusive.
export const clamp = (value: number, min: number, max: number): number => {
	// A swapped range is a caller bug: returning one of the bounds would hide it.
	if (min > max) {
		throw new RangeError("clamp: min must not be greater than max");
	}
	return Math.min(Math.max(value, min), max);
};
