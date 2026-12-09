import { describe, expect, it } from 'vitest';

import type { QuizExample } from '$lib/shared/types/quiz-card.type';

import { pickWeightedQuizExample, shuffleItems } from '$lib/shared/utils/quiz.util';

function makeQuizExample(id: string): QuizExample {
	return {
		_id: id,
		sourceSentenceTemplate: `ko {{---}} ${id}`,
		sourceFillText: `${id}-ko`,
		targetSentenceTemplate: `en {{---}} ${id}`,
		targetFillText: `${id}-en`,
		targetPronunciationText: `${id}-pronunciation`,
		reportCount: 0,
		addedAt: '2026-06-21T00:00:00.000Z'
	};
}

describe('quiz.util', () => {
	it('shuffles a copied list without changing the original order', () => {
		const items = ['a', 'b', 'c'];

		expect(shuffleItems(items, () => 0)).toEqual(['b', 'c', 'a']);
		expect(items).toEqual(['a', 'b', 'c']);
	});

	it('starts with equal probability when no examples have a recorded score', () => {
		const examples = [makeQuizExample('example-a'), makeQuizExample('example-b')];
		const picks = Array.from(
			{ length: 100 },
			(_, index) => pickWeightedQuizExample(examples, {}, undefined, (index + 0.5) / 100)._id
		);

		expect(picks.filter((value) => value === 'example-a')).toHaveLength(50);
		expect(picks.filter((value) => value === 'example-b')).toHaveLength(50);
	});

	it('favors unreviewed examples over completed ones scored zero while still favoring passed examples', () => {
		const examples = [
			makeQuizExample('completed'),
			makeQuizExample('unreviewed'),
			makeQuizExample('passed')
		];
		const scores = { completed: 0, passed: 2 };
		const picks = Array.from(
			{ length: 60 },
			(_, index) => pickWeightedQuizExample(examples, scores, undefined, (index + 0.5) / 60)._id
		);

		expect(picks.filter((value) => value === 'completed')).toHaveLength(10);
		expect(picks.filter((value) => value === 'unreviewed')).toHaveLength(20);
		expect(picks.filter((value) => value === 'passed')).toHaveLength(30);
	});

	it('favors examples with higher weakness scores', () => {
		const examples = [makeQuizExample('example-a'), makeQuizExample('example-b')];
		const picks = Array.from(
			{ length: 100 },
			(_, index) =>
				pickWeightedQuizExample(
					examples,
					{ 'example-a': 0, 'example-b': 4 },
					undefined,
					(index + 0.5) / 100
				)._id
		);

		expect(picks.filter((value) => value === 'example-a')).toHaveLength(17);
		expect(picks.filter((value) => value === 'example-b')).toHaveLength(83);
	});

	it('avoids repeating the last example when another example is available', () => {
		const examples = [makeQuizExample('example-a'), makeQuizExample('example-b')];
		const picked = pickWeightedQuizExample(examples, {}, 'example-a', 0.1);

		expect(picked._id).toBe('example-b');
	});
});
