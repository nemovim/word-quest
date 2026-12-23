import { describe, expect, it } from 'vitest';

import { readLearningTagReviews } from '../../scripts/learning-tag-review';

const word = { id: 'a'.repeat(24), sourceText: '공항', targetText: 'airport' };

describe('readLearningTagReviews', () => {
	it('keeps every goal of a word once, in a fixed order', () => {
		const rows = [{ ...word, learningTags: ['toeic', 'travel', 'toeic'] }];

		expect(readLearningTagReviews(JSON.stringify(rows))).toEqual([
			{ ...word, learningTags: ['travel', 'toeic'] }
		]);
	});

	it('accepts a word that suits no goal', () => {
		const rows = [{ ...word, learningTags: [] }];

		expect(readLearningTagReviews(JSON.stringify(rows))[0].learningTags).toEqual([]);
	});

	it.each([
		['an unjudged word', [{ ...word, learningTags: null }]],
		['an unknown tag', [{ ...word, learningTags: ['speaking'] }]],
		[
			'a duplicate id',
			[
				{ ...word, learningTags: [] },
				{ ...word, learningTags: [] }
			]
		],
		['an empty file', []]
	])('rejects %s', (_name, rows) => {
		expect(() => readLearningTagReviews(JSON.stringify(rows))).toThrow();
	});
});
