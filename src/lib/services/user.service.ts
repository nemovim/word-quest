import type { LevelReview } from '$lib/shared/types/review.type';
import type { User } from '$lib/shared/types/user.type';
import type { Voca } from '$lib/shared/types/voca.type';

import {
	createUser,
	findUserById as findStoredUserById,
	getUserById as getStoredUserById,
	saveUser as saveStoredUser
} from '$lib/repositories/user.repository';
import {
	LEVEL_HISTORY_INTERVAL_MS,
	MAX_LEVEL,
	MAX_REVIEW_STAGE,
	STARTING_USER_LEVEL
} from '$lib/shared/types/general.type';
import { clampNumber, roundTo2 } from '$lib/shared/utils/general.util';

const LEVEL_SAMPLE_LIMIT = 500;
const LEVEL_HISTORY_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const MIN_VOCABULARY_LEVEL = 0;
const LEVEL_SEARCH_ITERATIONS = 16;
const LEVEL_PROBABILITY_SCALE = 1.25;
const LEVEL_PRIOR_WEIGHT = 0.5;
const LEVEL_MASTERY_BASELINE = 0.8;
const LEVEL_MASTERY_BASELINE_LOGIT = Math.log(
	LEVEL_MASTERY_BASELINE / (1 - LEVEL_MASTERY_BASELINE)
);
const MASTERY_BY_STAGE = [0, 0.2, 0.5, 0.7, 0.8, 0.85, 0.88, 0.9] as const;
type VocaDifficulty = Pick<Voca, '_id' | 'difficultyLevel'>;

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

export function selectRecentLevelReviews<T extends LevelReview>(
	reviews: T[],
	limit = LEVEL_SAMPLE_LIMIT
): T[] {
	const latestByVocaId = new Map<string, { review: T; reviewedAt: number }>();

	for (const currentReview of reviews) {
		if (currentReview.correctCount + currentReview.wrongCount === 0) {
			continue;
		}

		const reviewedAt = Date.parse(currentReview.lastReviewedAt);
		const previousEntry = latestByVocaId.get(currentReview.vocaId);
		if (previousEntry == null || reviewedAt > previousEntry.reviewedAt) {
			latestByVocaId.set(currentReview.vocaId, { review: currentReview, reviewedAt });
		}
	}

	return [...latestByVocaId.values()]
		.sort((left, right) => right.reviewedAt - left.reviewedAt)
		.slice(0, limit)
		.map((entry) => entry.review);
}

function getExpectedMastery(level: number, difficultyLevel: number): number {
	const logit = (level - difficultyLevel) / LEVEL_PROBABILITY_SCALE + LEVEL_MASTERY_BASELINE_LOGIT;
	return 1 / (1 + Math.exp(-logit));
}

export function calculateVocabularyLevel(reviews: LevelReview[], vocas: VocaDifficulty[]): number {
	const selectedReviews = selectRecentLevelReviews(reviews);
	const vocaById = new Map(vocas.map((currentVoca) => [currentVoca._id, currentVoca]));
	const samples = selectedReviews.flatMap((currentReview) => {
		const difficultyLevel = vocaById.get(currentReview.vocaId)?.difficultyLevel;

		return difficultyLevel == null
			? []
			: [
					{
						difficultyLevel,
						mastery:
							MASTERY_BY_STAGE[
								Math.trunc(clampNumber(currentReview.reviewStage, 0, MAX_REVIEW_STAGE))
							] ?? 0
					}
				];
	});

	if (samples.length === 0) {
		return STARTING_USER_LEVEL;
	}

	const getLossDerivative = (level: number) =>
		samples.reduce(
			(total, sample) =>
				total +
				(getExpectedMastery(level, sample.difficultyLevel) - sample.mastery) /
					LEVEL_PROBABILITY_SCALE,
			LEVEL_PRIOR_WEIGHT * (level - STARTING_USER_LEVEL)
		);

	if (getLossDerivative(MIN_VOCABULARY_LEVEL) >= 0) {
		return MIN_VOCABULARY_LEVEL;
	}

	if (getLossDerivative(MAX_LEVEL) <= 0) {
		return MAX_LEVEL;
	}

	let lowerLevel = MIN_VOCABULARY_LEVEL;
	let upperLevel = MAX_LEVEL;

	for (let iteration = 0; iteration < LEVEL_SEARCH_ITERATIONS; iteration += 1) {
		const middleLevel = (lowerLevel + upperLevel) / 2;

		if (getLossDerivative(middleLevel) < 0) {
			lowerLevel = middleLevel;
		} else {
			upperLevel = middleLevel;
		}
	}

	return roundTo2(clampNumber((lowerLevel + upperLevel) / 2, MIN_VOCABULARY_LEVEL, MAX_LEVEL));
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
		levelHistory: [{ level: STARTING_USER_LEVEL, recordedAt: new Date().toISOString() }]
	});
}

export async function getUserById(userId: string): Promise<User> {
	return getStoredUserById(userId);
}

export async function saveUser(currentUser: User): Promise<User> {
	return saveStoredUser(currentUser);
}

export function rebuildUserLevel(
	currentUser: User,
	reviews: LevelReview[],
	vocas: VocaDifficulty[],
	now: Date
): User {
	const nextLevel = calculateVocabularyLevel(reviews, vocas);
	const nextUser =
		currentUser.currentLevel === nextLevel
			? currentUser
			: {
					...currentUser,
					currentLevel: nextLevel
				};

	return seedOrAppendLevelHistory(nextUser, nextLevel, now);
}
