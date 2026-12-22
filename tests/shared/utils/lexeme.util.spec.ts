import { describe, expect, it } from 'vitest';

import { isEnglishLexemeSurface } from '$lib/shared/utils/lexeme.util';

describe('lexeme.util', () => {
	it('accepts noun and verb inflections of the supplied lexeme', () => {
		expect(isEnglishLexemeSurface('attempt', 'attempts', 'noun')).toBe(true);
		expect(isEnglishLexemeSurface('try', 'tries', 'noun')).toBe(true);
		expect(isEnglishLexemeSurface('try', 'trying', 'verb')).toBe(true);
		expect(isEnglishLexemeSurface('stop', 'stopped', 'verb')).toBe(true);
		expect(isEnglishLexemeSurface('become closer', 'became closer', 'verb')).toBe(true);
		expect(isEnglishLexemeSurface('be worried', 'is worried', 'verb')).toBe(true);
		expect(isEnglishLexemeSurface('be worried', 'were worried', 'verb')).toBe(true);
		expect(isEnglishLexemeSurface('leave', 'left', 'verb')).toBe(true);
		expect(isEnglishLexemeSurface('go out', 'went out', 'verb')).toBe(true);
	});

	it.each([
		['shake hands', 'shook hands'],
		['hold fast to', 'held fast to'],
		['pay', 'paid'],
		['be caught', 'being caught'],
		['choose', 'chosen'],
		['overcome', 'overcame'],
		['put off', 'put off'],
		['lie down', 'lying down']
	])('accepts the irregular form of %s', (targetText, answer) => {
		expect(isEnglishLexemeSurface(targetText, answer, 'verb')).toBe(true);
	});

	it('rejects a synonym or a part-of-speech-changing answer', () => {
		expect(isEnglishLexemeSurface('attempt', 'trying', 'noun')).toBe(false);
		expect(isEnglishLexemeSurface('try', 'attempt', 'noun')).toBe(false);
	});
});
