import { error } from '@sveltejs/kit';
import mongoose from 'mongoose';

import type { LanguageCode } from '$lib/shared/types/general.type';
import type { ReviewEntity, ReviewCreate } from '$lib/shared/types/review.type';
import type { User } from '$lib/shared/types/user.type';

import ReviewModel from '$lib/models/review.model';
import UserModel from '$lib/models/user.model';
import { toPojo } from '$lib/shared/utils/general.util';

export async function countStudiedVocasByUser(
	excludedVocaIds: string[] = [],
	userIds?: string[]
): Promise<{ userId: string; count: number }[]> {
	return ReviewModel.aggregate([
		{
			$match: {
				...(userIds ? { userId: { $in: userIds } } : {}),
				$or: [{ correctCount: { $gt: 0 } }, { wrongCount: { $gt: 0 } }],
				...(excludedVocaIds.length ? { vocaId: { $nin: excludedVocaIds } } : {})
			}
		},
		{ $group: { _id: { userId: '$userId', vocaId: '$vocaId' } } },
		{ $group: { _id: '$_id.userId', count: { $sum: 1 } } },
		{ $project: { _id: 0, userId: '$_id', count: 1 } }
	]);
}

export async function findReviewsByUserId(userId: string): Promise<ReviewEntity[]> {
	const documents = await ReviewModel.find({ userId }).sort({ dueAt: 1, createdAt: 1 }).lean();
	return documents.map(toPojo<ReviewEntity>);
}

export async function findReviewVocaIdsByUser(userId: string): Promise<string[]> {
	return ReviewModel.distinct('vocaId', { userId });
}

export async function findReviewedVocaIds(): Promise<string[]> {
	return ReviewModel.distinct('vocaId');
}

export async function findDueReviewGroupsByUser(
	userId: string,
	directionField: 'promptLang' | 'answerLang',
	directionLang: LanguageCode,
	now: Date,
	limit: number,
	excludedVocaIds: string[]
): Promise<{ reviewed: ReviewEntity[]; new: ReviewEntity[] }> {
	const commonFilter = {
		userId,
		[directionField]: directionLang,
		dueAt: { $lte: now },
		...(excludedVocaIds.length === 0 ? {} : { vocaId: { $nin: excludedVocaIds } })
	};
	const [reviewedDocuments, newDocuments] = await Promise.all([
		ReviewModel.aggregate([
			{
				$match: { ...commonFilter, $or: [{ correctCount: { $gt: 0 } }, { wrongCount: { $gt: 0 } }] }
			},
			{ $set: { randomOrder: { $rand: {} } } },
			{ $sort: { dueAt: 1, randomOrder: 1 } },
			{ $limit: limit },
			{ $unset: 'randomOrder' }
		]),
		ReviewModel.aggregate([
			{ $match: { ...commonFilter, correctCount: 0, wrongCount: 0 } },
			{ $set: { randomOrder: { $rand: {} } } },
			{ $sort: { dueAt: 1, randomOrder: 1 } },
			{ $limit: limit },
			{ $unset: 'randomOrder' }
		])
	]);

	return {
		reviewed: reviewedDocuments.map(toPojo<ReviewEntity>),
		new: newDocuments.map(toPojo<ReviewEntity>)
	};
}

export async function findReviewedVocasByUserDirection(
	userId: string,
	directionField: 'promptLang' | 'answerLang',
	directionLang: LanguageCode
): Promise<Pick<ReviewEntity, 'vocaId' | 'reviewStage'>[]> {
	return ReviewModel.find({ userId, [directionField]: directionLang })
		.select({ _id: 0, vocaId: 1, reviewStage: 1 })
		.lean<Pick<ReviewEntity, 'vocaId' | 'reviewStage'>[]>();
}

export async function deleteReviewsByUserAndVoca(userId: string, vocaId: string): Promise<number> {
	const result = await ReviewModel.deleteMany({ userId, vocaId });
	return result.deletedCount ?? 0;
}

export async function deleteReviewsByVocaId(vocaId: string): Promise<number> {
	const result = await ReviewModel.deleteMany({ vocaId });
	return result.deletedCount ?? 0;
}

export async function getReviewSummary(
	userId: string,
	now: Date,
	longTermReviewStage: number,
	excludedVocaIds: string[]
): Promise<{
	totalReviewCount: number;
	todayStudiedCount: number;
	queuedNewCount: number;
	learningCount: number;
	memorizedCount: number;
}> {
	const koreaOffsetMs = 9 * 60 * 60 * 1000;
	const dayMs = 24 * 60 * 60 * 1000;
	const todayStart = new Date(
		Math.floor((now.getTime() + koreaOffsetMs) / dayMs) * dayMs - koreaOffsetMs
	);
	const isAnswered = {
		$or: [{ $gt: ['$correctCount', 0] }, { $gt: ['$wrongCount', 0] }]
	};
	const isUnanswered = {
		$and: [{ $eq: ['$correctCount', 0] }, { $eq: ['$wrongCount', 0] }]
	};
	const [summary] = await ReviewModel.aggregate([
		{
			$match: { userId, ...(excludedVocaIds.length ? { vocaId: { $nin: excludedVocaIds } } : {}) }
		},
		{
			$group: {
				_id: '$vocaId',
				answered: { $max: { $cond: [isAnswered, 1, 0] } },
				todayStudied: {
					$max: {
						$cond: [
							{
								$and: [
									isAnswered,
									{ $gte: ['$lastReviewedAt', todayStart] },
									{ $lte: ['$lastReviewedAt', now] }
								]
							},
							1,
							0
						]
					}
				},
				queuedNew: {
					$max: {
						$cond: [{ $and: [isUnanswered, { $lte: ['$dueAt', now] }] }, 1, 0]
					}
				},
				highestAnsweredStage: { $max: { $cond: [isAnswered, '$reviewStage', null] } }
			}
		},
		{
			$group: {
				_id: null,
				totalReviewCount: { $sum: '$answered' },
				todayStudiedCount: { $sum: '$todayStudied' },
				queuedNewCount: {
					$sum: {
						$cond: [{ $and: [{ $eq: ['$answered', 0] }, { $eq: ['$queuedNew', 1] }] }, 1, 0]
					}
				},
				learningCount: {
					$sum: {
						$cond: [
							{
								$and: [
									{ $eq: ['$answered', 1] },
									{ $lt: ['$highestAnsweredStage', longTermReviewStage] }
								]
							},
							1,
							0
						]
					}
				},
				memorizedCount: {
					$sum: {
						$cond: [
							{
								$and: [
									{ $eq: ['$answered', 1] },
									{ $gte: ['$highestAnsweredStage', longTermReviewStage] }
								]
							},
							1,
							0
						]
					}
				}
			}
		},
		{ $project: { _id: 0 } }
	]);

	return (
		summary ?? {
			totalReviewCount: 0,
			todayStudiedCount: 0,
			queuedNewCount: 0,
			learningCount: 0,
			memorizedCount: 0
		}
	);
}

export async function findReviewByUserAndVoca(
	userId: string,
	vocaId: string,
	promptLang: ReviewEntity['promptLang'],
	answerLang: ReviewEntity['answerLang']
): Promise<ReviewEntity | null> {
	const document = await ReviewModel.findOne({
		userId,
		vocaId,
		promptLang,
		answerLang
	}).lean();

	return document == null ? null : toPojo(document);
}

export async function hasReviewByUserAndVoca(userId: string, vocaId: string): Promise<boolean> {
	return (await ReviewModel.exists({ userId, vocaId })) != null;
}

export async function countVocasFirstReviewedSince(
	userId: string,
	since: Date,
	limit: number,
	excludedVocaIds: string[] = []
): Promise<number> {
	const [result] = await ReviewModel.aggregate([
		{
			$match: { userId, ...(excludedVocaIds.length ? { vocaId: { $nin: excludedVocaIds } } : {}) }
		},
		{ $group: { _id: '$vocaId', firstReviewedAt: { $min: '$createdAt' } } },
		{ $match: { firstReviewedAt: { $gte: since } } },
		{ $limit: limit },
		{ $count: 'count' }
	]);

	return result?.count ?? 0;
}

export async function getReviewByUserAndVoca(
	userId: string,
	vocaId: string,
	promptLang: ReviewEntity['promptLang'],
	answerLang: ReviewEntity['answerLang']
): Promise<ReviewEntity> {
	const currentReview = await findReviewByUserAndVoca(userId, vocaId, promptLang, answerLang);

	if (currentReview == null) {
		throw new Error(`Review not found: ${userId}/${vocaId}/${promptLang}/${answerLang}`);
	}

	return currentReview;
}

const standaloneClients = new WeakSet<mongoose.mongo.MongoClient>();

export function isStandaloneTransactionError(cause: unknown): boolean {
	return (
		cause instanceof mongoose.mongo.MongoServerError &&
		cause.code === 20 &&
		cause.message.includes('Transaction numbers are only allowed on a replica set member or mongos')
	);
}

type RatingChange = { before: User; after: User; turnId?: string; first?: boolean };

async function writeInLearningCycle<T>(
	userId: string,
	learningResetId: string | null | undefined,
	write: (session?: mongoose.ClientSession) => Promise<T>,
	rating?: RatingChange
): Promise<T> {
	if (learningResetId === undefined && !rating) return write();
	const commit = async (session?: mongoose.ClientSession) => {
		if (session || rating) {
			const user = await UserModel.updateOne(
				{
					_id: userId,
					learningResetId,
					...(rating
						? {
								...(rating.turnId ? { recentStudyTurns: { $ne: rating.turnId } } : {}),
								currentLevel: rating.before.currentLevel,
								ratingCount: rating.before.ratingCount ?? null
							}
						: {})
				},
				rating
					? {
							...(rating.first ? { $unset: { rankCount: 1 } } : {}),
							...(rating.turnId
								? { $push: { recentStudyTurns: { $each: [rating.turnId], $slice: -32 } } }
								: {}),
							$set: {
								currentLevel: rating.after.currentLevel,
								ratingCount: rating.after.ratingCount,
								...(rating.before.levelHistory === rating.after.levelHistory
									? {}
									: { levelHistory: rating.after.levelHistory })
							}
						}
					: { $inc: { learningWriteCount: 1 } },
				{ session, timestamps: false }
			);
			if (user.matchedCount === 0) error(409, '학습 기록이 변경됐어요. 문제를 다시 불러와 주세요.');
		}
		return write(session);
	};
	const client = mongoose.connection.getClient();
	if (client != null && standaloneClients.has(client)) return commit();
	try {
		return await mongoose.connection.transaction(commit);
	} catch (cause) {
		if (!isStandaloneTransactionError(cause)) throw cause;
		if (client != null) standaloneClients.add(client);
		return commit();
	}
}

export async function createReview(
	reviewData: ReviewCreate,
	learningResetId?: string | null
): Promise<ReviewEntity> {
	return writeInLearningCycle(reviewData.userId, learningResetId, async (session) => {
		const document =
			session == null
				? await ReviewModel.create(reviewData)
				: (await ReviewModel.create([reviewData], { session }))[0];
		return toPojo(document.toObject());
	});
}

export async function saveReview(
	currentReview: ReviewEntity,
	learningResetId?: string | null
): Promise<ReviewEntity> {
	return writeInLearningCycle(currentReview.userId, learningResetId, async (session) => {
		const { _id, createdAt: _createdAt, updatedAt: _updatedAt, ...reviewData } = currentReview;
		const document = await ReviewModel.findOneAndUpdate(
			{ _id },
			{ $set: toPojo(reviewData) },
			{ returnDocument: 'after', ...(session == null ? {} : { session }) }
		).lean();

		if (document == null) {
			throw new Error(`Review not found: ${_id}`);
		}

		return toPojo(document);
	});
}

export async function upsertReview(
	reviewData: ReviewCreate,
	learningResetId?: string | null,
	rating?: RatingChange
): Promise<ReviewEntity> {
	return writeInLearningCycle(
		reviewData.userId,
		learningResetId,
		async (session) => {
			const document = await ReviewModel.findOneAndUpdate(
				{
					userId: reviewData.userId,
					vocaId: reviewData.vocaId,
					promptLang: reviewData.promptLang,
					answerLang: reviewData.answerLang
				},
				{ $set: reviewData },
				{
					upsert: true,
					returnDocument: 'after',
					setDefaultsOnInsert: true,
					...(session == null ? {} : { session })
				}
			).lean();

			if (document == null) {
				throw new Error('Failed to upsert review.');
			}

			return toPojo(document);
		},
		rating
	);
}
