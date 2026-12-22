import type { Review } from '$lib/shared/types/review.type';
import type { User } from '$lib/shared/types/user.type';

import {
	createUser,
	findUserById as findStoredUserById,
	getUserById as getStoredUserById
} from '$lib/repositories/user.repository';
import {
	LEVEL_HISTORY_INTERVAL_MS,
	MAX_LEVEL,
	STARTING_USER_LEVEL
} from '$lib/shared/types/general.type';
import { clampNumber } from '$lib/shared/utils/general.util';
import { getExpectedMastery } from '$lib/shared/utils/level.util';

const LEVEL_HISTORY_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const MIN_VOCABULARY_LEVEL = 0;

function shouldAppendLevelHistory(currentUser: User, now: Date): boolean {
	const lastHistory = currentUser.levelHistory.at(-1);

	return (
		lastHistory != null &&
		new Date(lastHistory.recordedAt).getTime() + LEVEL_HISTORY_INTERVAL_MS <= now.getTime()
	);
}

function seedOrAppendLevelHistory(currentUser: User, nextLevel: number, now: Date): User {
	if (currentUser.levelHistory.length === 0) {
		return {
			...currentUser,
			levelHistory: [{ level: nextLevel, recordedAt: now.toISOString() }]
		};
	}

	if (!shouldAppendLevelHistory(currentUser, now)) {
		return currentUser;
	}

	const cutoffMs = now.getTime() - LEVEL_HISTORY_RETENTION_MS;
	const retainedHistory = currentUser.levelHistory.filter(
		(entry) => Date.parse(entry.recordedAt) >= cutoffMs
	);

	return {
		...currentUser,
		levelHistory: [...retainedHistory, { level: nextLevel, recordedAt: now.toISOString() }]
	};
}

export async function getOrCreateUser(userId: string, email: string, name: string): Promise<User> {
	const existingUser = await findStoredUserById(userId);

	if (existingUser != null) {
		return existingUser;
	}

	return createUser(userId, {
		email,
		name,
		currentLevel: STARTING_USER_LEVEL,
		ratingCount: 0,
		levelHistory: [{ level: STARTING_USER_LEVEL, recordedAt: new Date().toISOString() }]
	});
}

export async function getUserById(userId: string): Promise<User> {
	return getStoredUserById(userId);
}

// Accounts created before online ratings already have an estimated level.
export function ratingExperience(user: User): number {
	return user.ratingCount ?? 40;
}

export function rateAnswer(
	user: User,
	difficulty: number,
	correct: boolean | number,
	review: Pick<Review, 'correctCount' | 'wrongCount' | 'reviewStage'>,
	now: Date
): User {
	const count = ratingExperience(user);
	const exposures = review.correctCount + review.wrongCount;
	const weight = 1 / (1 + exposures);
	// Familiar words are easier to recall and less informative about general ability.
	const familiarity = exposures === 0 ? 0 : review.reviewStage * 0.25;
	const expected = getExpectedMastery(user.currentLevel + familiarity, difficulty);
	const rate = 0.16 + 1.2 * Math.exp(-count / 18);
	const level = clampNumber(
		user.currentLevel + rate * weight * (Number(correct) - expected),
		MIN_VOCABULARY_LEVEL,
		MAX_LEVEL
	);
	return seedOrAppendLevelHistory(
		{ ...user, currentLevel: level, ratingCount: count + weight },
		level,
		now
	);
}
