import mongoose from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { aggregateMock, findMock, updateUserMock, writeReviewMock } = vi.hoisted(() => ({
	aggregateMock: vi.fn(),
	findMock: vi.fn(),
	updateUserMock: vi.fn(),
	writeReviewMock: vi.fn()
}));

vi.mock('$lib/models/review.model', () => ({
	default: { aggregate: aggregateMock, find: findMock, findOneAndUpdate: writeReviewMock }
}));
vi.mock('$lib/models/user.model', () => ({ default: { updateOne: updateUserMock } }));

import { makeUser, makeReview } from '../helpers/factories';

import {
	countStudiedVocasByUser,
	countVocasFirstReviewedSince,
	findDueReviewGroupsByUser,
	findReviewedVocasByUserDirection,
	getReviewSummary,
	upsertReview
} from '$lib/repositories/review.repository';

describe('review.repository', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('writes the rating with the review and guards against stale answers', async () => {
		const session = {} as mongoose.ClientSession;
		const transaction = vi
			.spyOn(mongoose.connection, 'transaction')
			.mockImplementation(async (work) => work(session));
		const before = makeUser({ ratingCount: 0 });
		const after = { ...before, currentLevel: 3.2, ratingCount: 1 };
		updateUserMock.mockResolvedValue({ matchedCount: 1 });
		writeReviewMock.mockReturnValue({ lean: vi.fn().mockResolvedValue(makeReview()) });
		try {
			await upsertReview(makeReview(), null, { before, after, turnId: 'unique', first: true });
			expect(updateUserMock).toHaveBeenCalledWith(
				{
					_id: before._id,
					learningResetId: null,
					currentLevel: 3,
					ratingCount: 0,
					recentStudyTurns: { $ne: 'unique' }
				},
				{
					$set: { currentLevel: 3.2, ratingCount: 1 },
					$unset: { rankCount: 1 },
					$push: { recentStudyTurns: { $each: ['unique'], $slice: -32 } }
				},
				expect.objectContaining({ session })
			);
			expect(writeReviewMock).toHaveBeenCalledWith(
				expect.anything(),
				expect.anything(),
				expect.objectContaining({ session })
			);
		} finally {
			transaction.mockRestore();
		}
	});
	it('rejects reviews submitted by a learning cycle that has already been reset', async () => {
		const session = {} as mongoose.ClientSession;
		const transaction = vi
			.spyOn(mongoose.connection, 'transaction')
			.mockImplementation(async (work) => work(session));
		updateUserMock.mockResolvedValue({ matchedCount: 0 });
		try {
			await expect(upsertReview(makeReview(), 'old-cycle')).rejects.toMatchObject({ status: 409 });
			expect(updateUserMock).toHaveBeenCalledWith(
				{ _id: 'user-1', learningResetId: 'old-cycle' },
				expect.any(Object),
				expect.objectContaining({ session })
			);
			expect(writeReviewMock).not.toHaveBeenCalled();
		} finally {
			transaction.mockRestore();
		}
	});

	it('keeps ordinary study writes available on a standalone database', async () => {
		const standalone = new mongoose.mongo.MongoServerError({
			code: 20,
			message: 'Transaction numbers are only allowed on a replica set member or mongos'
		});
		const transaction = vi.spyOn(mongoose.connection, 'transaction').mockRejectedValue(standalone);
		const review = makeReview();
		writeReviewMock.mockReturnValue({ lean: vi.fn().mockResolvedValue(review) });
		try {
			await expect(upsertReview(review, null)).resolves.toMatchObject({ _id: review._id });
			expect(writeReviewMock).toHaveBeenCalledOnce();
		} finally {
			transaction.mockRestore();
		}
	});

	it('counts distinct answered words for each user', async () => {
		aggregateMock.mockResolvedValue([{ userId: 'user-1', count: 2 }]);
		await expect(countStudiedVocasByUser()).resolves.toEqual([{ userId: 'user-1', count: 2 }]);
		expect(aggregateMock).toHaveBeenCalledWith([
			{ $match: { $or: [{ correctCount: { $gt: 0 } }, { wrongCount: { $gt: 0 } }] } },
			{ $group: { _id: { userId: '$userId', vocaId: '$vocaId' } } },
			{ $group: { _id: '$_id.userId', count: { $sum: 1 } } },
			{ $project: { _id: 0, userId: '$_id', count: 1 } }
		]);
	});

	it('orders due reviews first with random tie breaking', async () => {
		const now = new Date('2026-09-10T00:00:00.000Z');
		aggregateMock
			.mockResolvedValueOnce([{ _id: 'reviewed' }])
			.mockResolvedValueOnce([{ _id: 'new' }]);

		await expect(
			findDueReviewGroupsByUser('user-1', 'promptLang', 'ko', now, 8, ['blocked'])
		).resolves.toEqual({ reviewed: [{ _id: 'reviewed' }], new: [{ _id: 'new' }] });
		expect(aggregateMock).toHaveBeenNthCalledWith(1, [
			{
				$match: {
					userId: 'user-1',
					promptLang: 'ko',
					dueAt: { $lte: now },
					vocaId: { $nin: ['blocked'] },
					$or: [{ correctCount: { $gt: 0 } }, { wrongCount: { $gt: 0 } }]
				}
			},
			{ $set: { randomOrder: { $rand: {} } } },
			{ $sort: { dueAt: 1, randomOrder: 1 } },
			{ $limit: 8 },
			{ $unset: 'randomOrder' }
		]);
		expect(aggregateMock).toHaveBeenNthCalledWith(2, [
			{
				$match: {
					userId: 'user-1',
					promptLang: 'ko',
					dueAt: { $lte: now },
					vocaId: { $nin: ['blocked'] },
					correctCount: 0,
					wrongCount: 0
				}
			},
			{ $set: { randomOrder: { $rand: {} } } },
			{ $sort: { dueAt: 1, randomOrder: 1 } },
			{ $limit: 8 },
			{ $unset: 'randomOrder' }
		]);
	});

	it('returns zero dashboard counts without review documents', async () => {
		aggregateMock.mockResolvedValue([]);

		await expect(getReviewSummary('user-1', new Date(), 6, [])).resolves.toEqual({
			totalReviewCount: 0,
			todayStudiedCount: 0,
			queuedNewCount: 0,
			learningCount: 0,
			memorizedCount: 0
		});
	});

	it('separates distinct answered reviews from queued new words and excludes unavailable work', async () => {
		aggregateMock.mockResolvedValue([]);
		const now = new Date('2026-09-10T00:00:00.000Z');

		await getReviewSummary('user-1', now, 6, ['reported', 'blocked']);

		const pipeline = aggregateMock.mock.calls[0]?.[0] as Array<Record<string, unknown>>;
		expect(pipeline).toEqual([
			{ $match: { userId: 'user-1', vocaId: { $nin: ['reported', 'blocked'] } } },
			expect.objectContaining({
				$group: expect.objectContaining({
					_id: '$vocaId',
					answered: expect.any(Object),
					queuedNew: expect.any(Object),
					highestAnsweredStage: expect.any(Object)
				})
			}),
			expect.objectContaining({
				$group: expect.objectContaining({
					_id: null,
					totalReviewCount: { $sum: '$answered' },
					queuedNewCount: expect.any(Object),
					learningCount: expect.any(Object),
					memorizedCount: expect.any(Object)
				})
			}),
			{ $project: { _id: 0 } }
		]);
	});

	it('counts each studied word once since Korean midnight', async () => {
		aggregateMock.mockResolvedValue([]);
		const now = new Date('2026-10-20T15:01:00.000Z');
		await getReviewSummary('user-1', now, 6, []);
		const pipeline = aggregateMock.mock.calls[0][0];
		expect(pipeline[1].$group.todayStudied).toEqual({
			$max: {
				$cond: [
					{
						$and: [
							{ $or: [{ $gt: ['$correctCount', 0] }, { $gt: ['$wrongCount', 0] }] },
							{ $gte: ['$lastReviewedAt', new Date('2026-10-20T15:00:00.000Z')] },
							{ $lte: ['$lastReviewedAt', now] }
						]
					},
					1,
					0
				]
			}
		});
		expect(pipeline[1].$group._id).toBe('$vocaId');
		expect(pipeline[2].$group.todayStudiedCount).toEqual({ $sum: '$todayStudied' });
	});
	it('loads reviewed vocas with their stage for one quiz direction', async () => {
		const reviewed = [{ vocaId: 'voca-1', reviewStage: 4 }];
		findMock.mockReturnValue({ select: () => ({ lean: async () => reviewed }) });

		await expect(findReviewedVocasByUserDirection('user-1', 'promptLang', 'ko')).resolves.toEqual(
			reviewed
		);
		expect(findMock).toHaveBeenCalledWith({ userId: 'user-1', promptLang: 'ko' });
	});

	it('counts distinct vocas by their first review time', async () => {
		aggregateMock.mockResolvedValue([{ count: 12 }]);
		const since = new Date('2026-07-24T00:00:00.000Z');

		await expect(countVocasFirstReviewedSince('user-1', since, 40)).resolves.toBe(12);
		expect(aggregateMock).toHaveBeenCalledWith([
			{ $match: { userId: 'user-1' } },
			{ $group: { _id: '$vocaId', firstReviewedAt: { $min: '$createdAt' } } },
			{ $match: { firstReviewedAt: { $gte: since } } },
			{ $limit: 40 },
			{ $count: 'count' }
		]);
	});
});
