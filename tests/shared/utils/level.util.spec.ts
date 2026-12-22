import { describe, expect, it } from 'vitest';

import {
	formatLevel,
	getNearestRankLevelPercentile,
	getWeeklyLevelDelta
} from '$lib/shared/utils/level.util';

describe('level.util', () => {
	it('truncates levels without dropping exact hundredths', () => {
		expect(formatLevel(3.14999)).toBe('3.14');
		expect(formatLevel(0.009)).toBe('0.00');
		for (let i = 0; i <= 1000; i++) {
			expect(formatLevel(i / 100)).toBe((i / 100).toFixed(2));
		}
	});

	it('uses the displayed levels for weekly changes', () => {
		expect(
			getWeeklyLevelDelta(3.1499, [{ level: 3.141, recordedAt: new Date().toISOString() }])
		).toBe(0);
	});

	it('falls back to level 1 when no learned difficulties exist', () => {
		expect(getNearestRankLevelPercentile([], 0.75)).toBe(1);
	});

	it('uses nearest-rank percentile for current level calculation', () => {
		expect(getNearestRankLevelPercentile([2, 4, 6, 8], 0.75)).toBe(6);
	});

	it('calculates weekly level delta from recent history only', () => {
		const now = Date.now();
		const weeklyDelta = getWeeklyLevelDelta(6.2, [
			{ level: 5.1, recordedAt: new Date(now - 1000 * 60 * 60 * 24 * 2).toISOString() },
			{ level: 3.4, recordedAt: new Date(now - 1000 * 60 * 60 * 24 * 10).toISOString() }
		]);

		expect(weeklyDelta).toBe(1.1);
	});
});
