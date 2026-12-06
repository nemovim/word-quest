import { describe, expect, it } from 'vitest';

import {
	hasTypographicApostrophe,
	normalizeApostrophes,
	normalizeEnglishAnswer
} from '$lib/shared/utils/english-text.util';

describe('english-text.util', () => {
	it('replaces every typographic apostrophe with the ASCII apostrophe', () => {
		expect(normalizeApostrophes('children´s wear')).toBe("children's wear");
		expect(normalizeApostrophes('‘one’s’ `x`')).toBe("'one's' 'x'");
		expect(normalizeApostrophes("it's fine")).toBe("it's fine");
	});

	it('detects typographic apostrophes', () => {
		expect(hasTypographicApostrophe('one’s')).toBe(true);
		expect(hasTypographicApostrophe("one's")).toBe(false);
	});

	it('builds an accent- and apostrophe-insensitive comparison key', () => {
		expect(normalizeEnglishAnswer('  Début  ’s Café ')).toBe("debut 's cafe");
		expect(normalizeEnglishAnswer('Türkiye')).toBe('turkiye');
	});
});
