import { describe, expect, it } from 'vitest';

import { makeReview, makeUser } from '../helpers/factories';

import { rateAnswer } from '$lib/services/user.service';
describe('user.service', () => {
	it('never penalizes easy correct answers even after the tenth word', () => {
		let user = makeUser({ currentLevel: 6, startingLevel: 6 });
		for (let i = 0; i < 30; i++) {
			const next = rateAnswer(user, 2, true, makeReview(), new Date());
			expect(next.currentLevel).toBeGreaterThan(user.currentLevel);
			user = next;
		}
		expect(user.currentLevel).toBeLessThan(6.1);
	});
	it('learns faster from surprising outcomes and downweights repeats', () => {
		const level = (difficulty: number, correct: boolean, count = 0, repeats = 0) =>
			rateAnswer(
				makeUser({ currentLevel: 5, ratingCount: count }),
				difficulty,
				correct,
				makeReview({ correctCount: repeats, reviewStage: repeats }),
				new Date()
			).currentLevel;
		expect(level(8, true)).toBeGreaterThan(level(2, true));
		expect(level(2, false)).toBeLessThan(level(8, false));
		expect(level(5, true)).toBeGreaterThan(level(5, true, 40));
		expect(level(5, true)).toBeGreaterThan(level(5, true, 0, 3));
		expect(level(5, false, 40)).toBeLessThan(5);
	});
	it('respects the player level bounds', () => {
		for (const level of [0, 10])
			expect(
				rateAnswer(makeUser({ currentLevel: level }), 5, level === 10, makeReview(), new Date())
					.currentLevel
			).toBe(level);
	});
	it('updates currentLevel and throttles level history entries', () => {
		const currentUser = makeUser({
			currentLevel: 1,
			levelHistory: [{ level: 1, recordedAt: '2026-06-28T00:00:00.000Z' }]
		});
		const reviews = [makeReview({ reviewStage: 5, correctCount: 2, wrongCount: 0 })];
		const insideThrottle = rateAnswer(
			currentUser,
			7,
			true,
			reviews[0],
			new Date('2026-06-28T01:00:00.000Z')
		);
		const afterThrottle = rateAnswer(
			currentUser,
			7,
			true,
			reviews[0],
			new Date('2026-06-28T07:00:00.000Z')
		);

		expect(insideThrottle.currentLevel).toBeGreaterThan(1);
		expect(insideThrottle.levelHistory).toEqual(currentUser.levelHistory);
		expect(afterThrottle.levelHistory).toHaveLength(2);
		expect(afterThrottle.levelHistory[1]?.level).toBe(afterThrottle.currentLevel);
	});

	it('prunes level history entries older than 90 days when appending', () => {
		const currentUser = makeUser({
			currentLevel: 1,
			levelHistory: [
				{ level: 1, recordedAt: '2026-01-01T00:00:00.000Z' },
				{ level: 1.5, recordedAt: '2026-06-01T00:00:00.000Z' }
			]
		});
		const reviews = [makeReview({ reviewStage: 5, correctCount: 2, wrongCount: 0 })];

		const updated = rateAnswer(
			currentUser,
			7,
			true,
			reviews[0],
			new Date('2026-06-28T07:00:00.000Z')
		);

		expect(updated.levelHistory).toHaveLength(2);
		expect(updated.levelHistory[0]?.recordedAt).toBe('2026-06-01T00:00:00.000Z');
	});
});
