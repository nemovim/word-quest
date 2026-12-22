import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { quizCardFindMock, vocaFindMock, countDocumentsMock } = vi.hoisted(() => ({
	quizCardFindMock: vi.fn(),
	vocaFindMock: vi.fn(),
	countDocumentsMock: vi.fn()
}));

vi.mock('$lib/models/quiz-card.model', () => ({
	default: {
		collection: { name: 'quizcards' },
		countDocuments: countDocumentsMock,
		find: quizCardFindMock
	}
}));

vi.mock('$lib/models/voca.model', () => ({
	default: { find: vocaFindMock }
}));

import { makeQuizCard, makeVoca } from '../helpers/factories';

import {
	calculateQuizDifficultyQuotas,
	calculateQuizDifficultyWindow,
	countVocasWithExamples,
	findNewQuizCandidates
} from '$lib/repositories/quiz-card.repository';

describe('quiz-card.repository', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('counts only words that have at least one saved example', async () => {
		countDocumentsMock.mockResolvedValue(321);

		await expect(countVocasWithExamples()).resolves.toBe(321);
		expect(countDocumentsMock).toHaveBeenCalledWith({ 'examples.0': { $exists: true } });
	});

	it('keeps new vocas within one difficulty step of the floored current level', () => {
		const newUserWindow = calculateQuizDifficultyWindow(1);
		const experiencedWindow = calculateQuizDifficultyWindow(5);

		expect(newUserWindow).toEqual({ lower: 1, upper: 2, spread: 1 });
		expect(experiencedWindow).toEqual({ lower: 4, upper: 6, spread: 2 });
		expect(calculateQuizDifficultyWindow(5.9)).toEqual({ lower: 4, upper: 6, spread: 2 });
	});

	it('centers the mature mix across easier, current, and harder vocas', () => {
		expect(calculateQuizDifficultyQuotas(5.9, 9)).toEqual([
			{ difficultyLevel: 4, count: 2 },
			{ difficultyLevel: 5, count: 5 },
			{ difficultyLevel: 6, count: 2 }
		]);
		expect(calculateQuizDifficultyQuotas(1, 9)).toEqual([
			{ difficultyLevel: 1, count: 7 },
			{ difficultyLevel: 2, count: 2 }
		]);
		expect(calculateQuizDifficultyQuotas(10, 9)).toEqual([
			{ difficultyLevel: 9, count: 2 },
			{ difficultyLevel: 10, count: 7 }
		]);
		expect(calculateQuizDifficultyQuotas(5, 2)).toEqual([
			{ difficultyLevel: 4, count: 0 },
			{ difficultyLevel: 5, count: 1 },
			{ difficultyLevel: 6, count: 1 }
		]);
	});

	it('includes fractional words in the nearest difficulty quota and fills missing quotas', async () => {
		const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
		const fractional = makeVoca({
			_id: 'voca-fractional',
			normalizedTargetText: 'voca-fractional',
			difficultyLevel: 3.93,
			utilityScore: 5,
			originKey: 'easy-1'
		});
		const vocasByLevel = new Map([
			[
				4,
				[
					fractional,
					makeVoca({
						_id: 'voca-easy-2',
						normalizedTargetText: 'voca-easy-2',
						difficultyLevel: 4,
						utilityScore: 4,
						originKey: 'easy-2'
					}),
					makeVoca({
						_id: 'voca-fallback',
						normalizedTargetText: 'voca-fallback',
						difficultyLevel: 4,
						utilityScore: 4,
						originKey: 'easy-3'
					})
				]
			],
			[5, []],
			[6, []],
			[7, []]
		]);
		const selectedVocas = vocasByLevel.get(4) ?? [];
		const selectedIds = selectedVocas.map((voca) => voca._id);
		type CandidateFilter = {
			difficultyLevel?: { $gte: number };
		};
		vocaFindMock.mockImplementation((filter: CandidateFilter) =>
			filter.difficultyLevel == null
				? { lean: async () => selectedVocas }
				: {
						sort: () => ({
							limit: () => ({
								select: () => ({
									lean: async () => vocasByLevel.get(filter.difficultyLevel!.$gte + 0.5) ?? []
								})
							})
						})
					}
		);
		quizCardFindMock
			.mockReturnValueOnce({
				select: () => ({
					lean: async () => selectedIds.map((vocaId) => ({ vocaId }))
				})
			})
			.mockReturnValueOnce({
				lean: async () => selectedIds.map((vocaId) => makeQuizCard({ vocaId }))
			});

		const result = await findNewQuizCandidates({
			currentLevel: 5,
			excludedVocaIds: ['voca-reviewed'],
			limit: 10
		});

		expect(result.map((candidate) => candidate.voca._id)).toEqual([
			'voca-fractional',
			'voca-easy-2',
			'voca-fallback'
		]);
		expect(result[0]?.voca.difficultyLevel).toBe(3.93);
		expect(vocaFindMock).toHaveBeenCalledTimes(10);
		for (const minUtilityScore of [3.5, 3, 2]) {
			expect(vocaFindMock).toHaveBeenCalledWith({
				difficultyLevel: { $gte: 3.5, $lt: 4.5 },
				utilityScore: { $gte: minUtilityScore },
				hasExamples: { $ne: false },
				goalOnly: { $ne: true },
				scoreEvaluationDeferred: { $ne: true },
				quizExcludedByReportId: { $exists: false },
				quizExclusionRule: { $exists: false },
				_id: { $nin: ['voca-reviewed'] }
			});
		}
		expect(quizCardFindMock).toHaveBeenNthCalledWith(1, {
			vocaId: { $in: selectedIds },
			'examples.0': { $exists: true }
		});
		expect(quizCardFindMock).toHaveBeenNthCalledWith(2, {
			vocaId: { $in: selectedIds },
			'examples.0': { $exists: true }
		});
		expect(vocaFindMock).toHaveBeenLastCalledWith({
			_id: { $in: selectedIds }
		});
		expect(randomSpy).toHaveBeenCalledTimes(3);
	});

	it('skips the full-level sort when enough useful words are found', async () => {
		const vocas = Array.from({ length: 100 }, (_, index) => makeVoca({ _id: `voca-${index}` }));
		vocaFindMock.mockReturnValue({
			sort: () => ({ limit: () => ({ select: () => ({ lean: async () => vocas }) }) })
		});
		quizCardFindMock.mockReturnValue({ select: () => ({ lean: async () => [] }) });

		await findNewQuizCandidates({
			currentLevel: 5,
			difficultyBands: [5],
			excludedVocaIds: [],
			limit: 10
		});

		expect(vocaFindMock).toHaveBeenCalledOnce();
		expect(vocaFindMock).toHaveBeenCalledWith(
			expect.objectContaining({ utilityScore: { $gte: 3.5 } })
		);
	});

	it('offers one entry per English word and skips held words and learned meanings', async () => {
		const vocas = [
			makeVoca({ _id: 'now-1', normalizedTargetText: 'now', utilityScore: 4.8 }),
			makeVoca({ _id: 'now-2', normalizedTargetText: 'now', utilityScore: 4.7 }),
			makeVoca({ _id: 'eat', normalizedTargetText: 'eat', utilityScore: 4.6 })
		];
		vocaFindMock.mockImplementation((filter) =>
			filter._id?.$in
				? { lean: async () => vocas.filter(({ _id }) => filter._id.$in.includes(_id)) }
				: { sort: () => ({ limit: () => ({ select: () => ({ lean: async () => vocas }) }) }) }
		);
		quizCardFindMock.mockImplementation(({ vocaId: { $in: ids } }) => ({
			select: () => ({ lean: async () => ids.map((vocaId: string) => ({ vocaId })) }),
			lean: async () => ids.map((vocaId: string) => makeQuizCard({ vocaId }))
		}));

		const candidates = await findNewQuizCandidates({
			currentLevel: 3,
			difficultyBands: [3],
			excludedVocaIds: [],
			excludedWords: ['today'],
			limit: 9
		});

		expect(candidates.map(({ voca }) => voca._id).sort()).toEqual(['eat', 'now-1']);
		expect(vocaFindMock).toHaveBeenCalledWith(
			expect.objectContaining({
				normalizedTargetText: { $nin: ['today'] }
			})
		);
	});

	it('does not query the database when no new cards are requested', async () => {
		await expect(
			findNewQuizCandidates({
				currentLevel: 3,
				excludedVocaIds: [],
				limit: 0
			})
		).resolves.toEqual([]);

		expect(vocaFindMock).not.toHaveBeenCalled();
		expect(quizCardFindMock).not.toHaveBeenCalled();
	});

	it('fills a specialty goal from its parent before using general vocabulary', async () => {
		const statistics = makeVoca({
			_id: 'statistics',
			normalizedTargetText: 'statistics',
			difficultyLevel: 5,
			utilityScore: 2.2,
			learningTags: ['statistics', 'academic'],
			goalOnly: true
		});
		const academic = makeVoca({
			_id: 'academic',
			normalizedTargetText: 'academic',
			difficultyLevel: 5,
			utilityScore: 2.4,
			learningTags: ['academic']
		});
		const general = makeVoca({
			_id: 'general',
			normalizedTargetText: 'general',
			difficultyLevel: 5,
			utilityScore: 4.5
		});
		const vocas = [statistics, academic, general];
		vocaFindMock.mockImplementation((filter) => {
			if (filter._id?.$in) {
				return {
					lean: async () => vocas.filter(({ _id }) => filter._id.$in.includes(_id))
				};
			}
			const available = vocas.filter((voca) =>
				filter.learningTags == null
					? !voca.goalOnly
					: voca.learningTags?.includes(filter.learningTags)
			);
			return {
				sort: () => ({
					limit: () => ({
						select: () => ({
							lean: async () =>
								available.filter(
									({ _id, difficultyLevel }) =>
										difficultyLevel === filter.difficultyLevel.$gte + 0.5 &&
										!filter._id?.$nin.includes(_id)
								)
						})
					})
				})
			};
		});
		quizCardFindMock.mockImplementation(({ vocaId: { $in: ids } }) => ({
			select: () => ({ lean: async () => ids.map((vocaId: string) => ({ vocaId })) }),
			lean: async () => ids.map((vocaId: string) => makeQuizCard({ vocaId }))
		}));

		const candidates = await findNewQuizCandidates({
			currentLevel: 5,
			difficultyBands: [5],
			excludedVocaIds: ['previously-seen'],
			learningTag: 'statistics',
			limit: 3
		});

		expect(candidates.map(({ voca }) => voca._id)).toEqual(['statistics', 'academic', 'general']);
		expect(vocaFindMock).toHaveBeenCalledWith(
			expect.objectContaining({
				learningTags: 'statistics',
				difficultyLevel: { $gte: 4.5, $lt: 5.5 },
				_id: { $nin: ['previously-seen'] }
			})
		);
		expect(vocaFindMock).toHaveBeenCalledWith(
			expect.objectContaining({
				learningTags: 'academic',
				difficultyLevel: { $gte: 4.5, $lt: 5.5 },
				_id: { $nin: ['previously-seen', 'statistics'] }
			})
		);
		expect(vocaFindMock).toHaveBeenCalledWith(
			expect.objectContaining({
				difficultyLevel: { $gte: 4.5, $lt: 5.5 },
				goalOnly: { $ne: true },
				_id: { $nin: ['previously-seen', 'statistics', 'academic'] }
			})
		);
	});
});
