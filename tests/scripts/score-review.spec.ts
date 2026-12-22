import { describe, expect, it } from 'vitest';

import { readScoreReviews } from '../../scripts/score-review';

const row = {
	id: '0123456789abcdef01234567',
	sourceText: '여기',
	targetText: 'here',
	koreanUsage: 4.8,
	targetUsage: 4.6
};

describe('score review', () => {
	it('uses the lower usage score and keeps an explicit rejection at zero', () => {
		const rejected = { ...row, id: 'f'.repeat(24), koreanUsage: 0 };
		expect(
			readScoreReviews(JSON.stringify([row, rejected])).map((review) => review.utilityScore)
		).toEqual([4.6, 0]);
	});

	it('rejects unfinished, out-of-range and duplicate rows', () => {
		for (const rows of [
			[{ ...row, koreanUsage: null }],
			[{ ...row, koreanUsage: 0.5 }],
			[{ ...row, targetUsage: 5.1 }],
			[{ ...row, targetUsage: 3.25 }],
			[row, row],
			[]
		])
			expect(() => readScoreReviews(JSON.stringify(rows))).toThrow();
	});
});
