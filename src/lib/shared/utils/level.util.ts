import { MAX_LEVEL, MIN_LEVEL } from '$lib/shared/types/general.type';
import { clampNumber, roundTo2 } from '$lib/shared/utils/general.util';

export const LEVEL_PROBABILITY_SCALE = 1.25;
const LEVEL_MASTERY_BASELINE_LOGIT = Math.log(0.8 / (1 - 0.8));

export function displayLevel(level: number): number {
	// Multiplication can put an exact decimal just below its boundary (1.15 * 100).
	const cents = Math.floor(level * 100);
	const next = (cents + 1) / 100;
	return next <= level ? next : cents / 100;
}

export function formatLevel(level: number): string {
	return displayLevel(level).toFixed(2);
}

export function getExpectedMastery(level: number, difficultyLevel: number): number {
	const logit = (level - difficultyLevel) / LEVEL_PROBABILITY_SCALE + LEVEL_MASTERY_BASELINE_LOGIT;
	return 1 / (1 + Math.exp(-logit));
}

export function getNearestRankLevelPercentile(levels: number[], percentile: number): number {
	if (levels.length === 0) {
		return MIN_LEVEL;
	}

	const sortedLevels = [...levels].sort((left, right) => left - right);
	const rank = Math.max(1, Math.ceil(sortedLevels.length * percentile));
	const nextLevel = sortedLevels[Math.min(sortedLevels.length - 1, rank - 1)];

	return clampNumber(roundTo2(nextLevel), MIN_LEVEL, MAX_LEVEL);
}

export function getWeeklyLevelDelta(
	currentLevel: number,
	levelHistory: Array<{ level: number; recordedAt: string }>
): number {
	const threshold = Date.now() - 1000 * 60 * 60 * 24 * 7;
	const weeklyEntries = levelHistory.filter(
		(history) => new Date(history.recordedAt).getTime() >= threshold
	);

	if (weeklyEntries.length === 0) {
		return 0;
	}

	return roundTo2(displayLevel(currentLevel) - displayLevel(weeklyEntries[0].level));
}
