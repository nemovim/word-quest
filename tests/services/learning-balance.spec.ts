import { describe, it, expect } from 'vitest';

import { makeUser } from '../helpers/factories';

import { rateAnswer } from '$lib/services/user.service';
import { calculateAdjustedDifficulty } from '$lib/services/voca.service';
import { getExpectedMastery } from '$lib/shared/utils/level.util';
import { answerScore } from '$lib/shared/utils/review.util';

function seededRandom(seed: number) {
	return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}

describe('long-term learning balance', () => {
	it.each([1, 3, 6, 9])(
		'stays near ability %i when half of first misses are corrected',
		(ability) => {
			const random = seededRandom(583);
			const now = new Date('2026-01-01');
			const review = { correctCount: 0, wrongCount: 0, reviewStage: 0 };
			let total = 0;
			for (let learner = 0; learner < 40; learner++) {
				let user = makeUser({ currentLevel: 2, ratingCount: 0 });
				for (let i = 0; i < 1000; i++) {
					const difficulty = Math.max(
						1,
						Math.min(10, Math.round(user.currentLevel) + [0, 0, 0, -1, 1][i % 5])
					);
					const expected = getExpectedMastery(ability, difficulty);
					const score =
						random() < expected
							? answerScore('correct', 0)
							: random() < 0.5
								? answerScore('correct', 1)
								: answerScore('pass', 1);
					user = rateAnswer(user, difficulty, score, review, now);
				}
				total += user.currentLevel;
			}
			expect(Math.abs(total / 40 - ability)).toBeLessThan(0.4);
		}
	);
	it.each([2, 5, 8])('moves a word toward difficulty %i over 10,000 first encounters', (target) => {
		const random = seededRandom(336);
		let difficulty = 5;
		for (let i = 0; i < 10000; i++) {
			difficulty = calculateAdjustedDifficulty(
				difficulty,
				5,
				random() < getExpectedMastery(5, target),
				i
			);
		}
		expect(Math.abs(difficulty - target)).toBeLessThan(0.35);
	});
	it('still follows a change in ability after extensive study', () => {
		const random = seededRandom(291);
		let user = makeUser({ currentLevel: 3, ratingCount: 100000 });
		const now = new Date();
		for (let i = 0; i < 500; i++) {
			const difficulty = Math.round(user.currentLevel);
			user = rateAnswer(
				user,
				difficulty,
				random() < getExpectedMastery(6, difficulty),
				{ correctCount: 0, wrongCount: 0, reviewStage: 0 },
				now
			);
		}
		expect(user.currentLevel).toBeGreaterThan(5.4);
	});
});
