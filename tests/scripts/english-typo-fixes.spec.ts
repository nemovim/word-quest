import { describe, expect, it } from 'vitest';

import { fixEnglishTypos } from '../../scripts/english-typo-fixes';

describe('fixEnglishTypos', () => {
	it('fixes whole-word typos and keeps the first letter case', () => {
		expect(fixEnglishTypos('a monastry')).toBe('a monastery');
		expect(fixEnglishTypos('Missle launch')).toBe('Missile launch');
		expect(fixEnglishTypos('a hired solider')).toBe('a hired soldier');
	});

	it('leaves real words and partial matches alone', () => {
		expect(fixEnglishTypos('a solider wall')).toBe('a solider wall');
		expect(fixEnglishTypos('missles')).toBe('missles');
	});
});
