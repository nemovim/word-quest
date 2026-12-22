import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeUser } from '../helpers/factories';

import * as QuizReportRepository from '$lib/repositories/quiz-report.repository';
import * as ReviewRepository from '$lib/repositories/review.repository';
import * as UserRepository from '$lib/repositories/user.repository';
import * as VocaRepository from '$lib/repositories/voca.repository';
import { LONG_TERM_REVIEW_STAGE } from '$lib/shared/types/general.type';
import { loadRanking, loadSummary } from '$lib/usecases/dashboard.usecase';

describe('dashboard.usecase', () => {
	beforeEach(() => {
		vi.restoreAllMocks();
	});

	it('returns shared ranks and only public ranking details', async () => {
		vi.spyOn(ReviewRepository, 'findReviewedVocaIds').mockResolvedValue(['studied', 'blocked']);
		vi.spyOn(VocaRepository, 'findPermanentlyExcludedVocaIds').mockResolvedValue(['blocked']);
		vi.spyOn(ReviewRepository, 'countStudiedVocasByUser').mockResolvedValue([
			{ userId: 'first', count: 10 },
			{ userId: 'me', count: 12 },
			{ userId: 'third', count: 30 }
		]);
		vi.spyOn(UserRepository, 'cacheStudyCounts').mockResolvedValue();
		vi.spyOn(UserRepository, 'findUsersForRanking').mockResolvedValue([
			{ _id: 'beginner', currentLevel: 4 },
			{ _id: 'first', currentLevel: 3.008 },
			{ _id: 'me', currentLevel: 3 },
			{ _id: 'third', currentLevel: 2 }
		]);

		expect(await loadRanking(makeUser({ _id: 'me' }))).toEqual([
			{
				rank: 1,
				name: expect.stringMatching(/^모험가 /),
				level: 3,
				studiedCount: 10,
				isCurrentUser: false
			},
			{
				rank: 1,
				name: expect.stringMatching(/^모험가 /),
				level: 3,
				studiedCount: 12,
				isCurrentUser: true
			},
			{
				rank: 3,
				name: expect.stringMatching(/^모험가 /),
				level: 2,
				studiedCount: 30,
				isCurrentUser: false
			}
		]);
		expect(vi.mocked(VocaRepository.findPermanentlyExcludedVocaIds).mock.calls[0]?.[0]).toEqual([
			'studied',
			'blocked'
		]);
		expect(ReviewRepository.countStudiedVocasByUser).toHaveBeenCalledWith(
			['blocked'],
			['beginner', 'first', 'me', 'third']
		);
		const updated = await loadRanking(makeUser({ _id: 'me', currentLevel: 3.1499 }));
		expect(updated[0]).toMatchObject({ rank: 1, isCurrentUser: true, level: 3.14 });
		expect(updated[1].rank).toBe(2);
		expect(UserRepository.findUsersForRanking).toHaveBeenCalledOnce();
	});

	it('passes pending reports and permanently blocked words to the summary', async () => {
		vi.spyOn(ReviewRepository, 'findReviewVocaIdsByUser').mockResolvedValue([
			'blocked',
			'duplicate'
		]);
		vi.spyOn(QuizReportRepository, 'findPendingReportedVocaIds').mockResolvedValue([
			'reported',
			'duplicate'
		]);
		vi.spyOn(VocaRepository, 'findPermanentlyExcludedVocaIds').mockResolvedValue([
			'blocked',
			'duplicate'
		]);
		const getReviewSummarySpy = vi.spyOn(ReviewRepository, 'getReviewSummary').mockResolvedValue({
			totalReviewCount: 0,
			todayStudiedCount: 0,
			queuedNewCount: 0,
			learningCount: 0,
			memorizedCount: 0
		});
		const user = makeUser();

		await loadSummary(user);
		expect(VocaRepository.findPermanentlyExcludedVocaIds).toHaveBeenCalledWith([
			'blocked',
			'duplicate'
		]);

		expect(getReviewSummarySpy).toHaveBeenCalledWith(
			user._id,
			expect.any(Date),
			LONG_TERM_REVIEW_STAGE,
			['reported', 'duplicate', 'blocked']
		);
	});
});
