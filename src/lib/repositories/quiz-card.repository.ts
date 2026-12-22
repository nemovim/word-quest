import type { LearningTag } from '$lib/shared/types/learning-goal.type';
import type { QuizCardEntity, QuizCardCreate } from '$lib/shared/types/quiz-card.type';
import type { VocaEntity } from '$lib/shared/types/voca.type';

import QuizCardModel from '$lib/models/quiz-card.model';
import VocaModel from '$lib/models/voca.model';
import {
	MAX_LEVEL,
	MIN_RECOMMENDED_UTILITY_SCORE,
	MIN_LEVEL
} from '$lib/shared/types/general.type';
import { getParentLearningTag } from '$lib/shared/types/learning-goal.type';
import { clampNumber, toPojo } from '$lib/shared/utils/general.util';

export type QuizCandidate = {
	quizCard: QuizCardEntity;
	voca: VocaEntity;
};

type PreselectedVoca = Pick<
	VocaEntity,
	'_id' | 'originKey' | 'difficultyLevel' | 'utilityScore' | 'normalizedTargetText'
>;

type NewQuizCandidateQuery = {
	currentLevel: number;
	excludedVocaIds: string[];
	/** English words whose learned meaning is not settled yet, so no other entry of them is new. */
	excludedWords?: string[];
	limit: number;
	targetLang?: VocaEntity['targetLang'];
	challengeOffset?: number;
	difficultyBands?: number[];
	learningTag?: LearningTag;
};

const PRESELECTED_VOCAS_PER_LEVEL = 100;
/** Tried in order: most levels fill up early, without sorting every word of the level. */
const PRESELECTION_UTILITY_SCORES = [3.5, 3, MIN_RECOMMENDED_UTILITY_SCORE];

export function calculateQuizDifficultyWindow(currentLevel: number): {
	lower: number;
	upper: number;
	spread: number;
} {
	const baseDifficulty = Math.trunc(clampNumber(currentLevel, MIN_LEVEL, MAX_LEVEL));
	const lower = Math.max(MIN_LEVEL, baseDifficulty - 1);
	const upper = Math.min(MAX_LEVEL, baseDifficulty + 1);

	return {
		lower,
		upper,
		spread: upper - lower
	};
}

export function calculateQuizDifficultyQuotas(
	currentLevel: number,
	limit: number,
	challengeOffset = 1
): Array<{ difficultyLevel: number; count: number }> {
	if (limit <= 0) return [];

	const baseDifficulty = Math.trunc(clampNumber(currentLevel, MIN_LEVEL, MAX_LEVEL));
	const side = Math.round(limit / (challengeOffset > 1 ? 3 : 5));
	const easyCount = limit === 2 ? 0 : side;
	const harderCount = limit === 2 ? 1 : side;
	const currentCount = limit - easyCount - harderCount;
	const countsByDifficulty = new Map<number, number>();
	const addCount = (difficultyLevel: number, count: number) => {
		const normalizedDifficulty = Math.trunc(clampNumber(difficultyLevel, MIN_LEVEL, MAX_LEVEL));
		countsByDifficulty.set(
			normalizedDifficulty,
			(countsByDifficulty.get(normalizedDifficulty) ?? 0) + count
		);
	};

	addCount(baseDifficulty - 1, easyCount);
	addCount(baseDifficulty, currentCount);
	addCount(baseDifficulty + challengeOffset, harderCount);

	return [...countsByDifficulty.entries()].map(([difficultyLevel, count]) => ({
		difficultyLevel,
		count
	}));
}

async function findQuizCardById(quizCardId: string): Promise<QuizCardEntity | null> {
	const raw = await QuizCardModel.findById(quizCardId).lean();
	return raw == null ? null : toPojo(raw);
}

export async function getQuizCardById(quizCardId: string): Promise<QuizCardEntity> {
	const currentQuizCard = await findQuizCardById(quizCardId);

	if (currentQuizCard == null) {
		throw new Error(`Quiz card not found: ${quizCardId}`);
	}

	return currentQuizCard;
}

export async function findQuizCardByVocaId(vocaId: string): Promise<QuizCardEntity | null> {
	const raw = await QuizCardModel.findOne({ vocaId }).lean();
	return raw == null ? null : toPojo(raw);
}

export async function countVocasWithExamples(): Promise<number> {
	return QuizCardModel.countDocuments({ 'examples.0': { $exists: true } });
}

async function findPreselectedVocas(input: NewQuizCandidateQuery): Promise<PreselectedVoca[]> {
	const difficultyWindow = calculateQuizDifficultyWindow(input.currentLevel);
	const difficultyLevels =
		input.difficultyBands ??
		(input.challengeOffset != null
			? calculateQuizDifficultyQuotas(input.currentLevel, input.limit, input.challengeOffset).map(
					(q) => q.difficultyLevel
				)
			: Array.from({ length: MAX_LEVEL - MIN_LEVEL + 1 }, (_, index) => MIN_LEVEL + index).filter(
					(difficultyLevel) =>
						difficultyLevel >= difficultyWindow.lower && difficultyLevel <= difficultyWindow.upper
				));
	const documentsByLevel = await Promise.all(
		difficultyLevels.map(async (difficultyLevel) => {
			const filter = {
				...(input.targetLang == null ? {} : { targetLang: input.targetLang }),
				...(input.learningTag == null
					? { goalOnly: { $ne: true } }
					: { learningTags: input.learningTag }),
				difficultyLevel: { $gte: difficultyLevel - 0.5, $lt: difficultyLevel + 0.5 },
				hasExamples: { $ne: false },
				scoreEvaluationDeferred: { $ne: true },
				quizExcludedByReportId: { $exists: false },
				quizExclusionRule: { $exists: false },
				...(input.excludedVocaIds.length === 0 ? {} : { _id: { $nin: input.excludedVocaIds } }),
				...(input.excludedWords?.length
					? { normalizedTargetText: { $nin: input.excludedWords } }
					: {})
			};
			let documents: unknown[] = [];
			for (const minUtilityScore of PRESELECTION_UTILITY_SCORES) {
				documents = await VocaModel.find({ ...filter, utilityScore: { $gte: minUtilityScore } })
					.sort({ utilityScore: -1, originKey: 1 })
					.limit(PRESELECTED_VOCAS_PER_LEVEL)
					.select({ originKey: 1, difficultyLevel: 1, utilityScore: 1, normalizedTargetText: 1 })
					.lean();
				if (documents.length >= PRESELECTED_VOCAS_PER_LEVEL) break;
			}
			return documents.map(toPojo<PreselectedVoca>);
		})
	);

	return documentsByLevel.flat();
}

async function selectNewQuizCandidates(input: NewQuizCandidateQuery): Promise<QuizCandidate[]> {
	const vocas = await findPreselectedVocas(input);
	if (vocas.length === 0) return [];
	const quizCardRefs = await QuizCardModel.find({
		vocaId: { $in: vocas.map((voca) => voca._id) },
		'examples.0': { $exists: true }
	})
		.select({ vocaId: 1 })
		.lean();
	const vocaIdsWithExamples = new Set(quizCardRefs.map((quizCard) => quizCard.vocaId));
	const available = vocas.filter((voca) => vocaIdsWithExamples.has(voca._id));
	const randomOrderByVocaId = new Map(available.map((voca) => [voca._id, Math.random()]));
	const compareRandomOrder = (left: PreselectedVoca, right: PreselectedVoca): number =>
		(randomOrderByVocaId.get(left._id) ?? 0) - (randomOrderByVocaId.get(right._id) ?? 0) ||
		left.originKey.localeCompare(right.originKey);
	const byUtilityAndDistance = (left: PreselectedVoca, right: PreselectedVoca): number =>
		(right.utilityScore ?? 0) - (left.utilityScore ?? 0) ||
		Math.abs((left.difficultyLevel ?? input.currentLevel) - input.currentLevel) -
			Math.abs((right.difficultyLevel ?? input.currentLevel) - input.currentLevel) ||
		compareRandomOrder(left, right);
	const byDistanceAndUtility = (left: PreselectedVoca, right: PreselectedVoca): number =>
		Math.abs((left.difficultyLevel ?? input.currentLevel) - input.currentLevel) -
			Math.abs((right.difficultyLevel ?? input.currentLevel) - input.currentLevel) ||
		(right.utilityScore ?? 0) - (left.utilityScore ?? 0) ||
		compareRandomOrder(left, right);
	// One entry per English word: 지금 → now and 이제 → now must not come up together.
	const candidateByWord = new Map<string, PreselectedVoca>();
	for (const voca of available.sort(byUtilityAndDistance)) {
		if (!candidateByWord.has(voca.normalizedTargetText))
			candidateByWord.set(voca.normalizedTargetText, voca);
	}
	const candidates = [...candidateByWord.values()];
	const fallback = [...candidates].sort(byDistanceAndUtility);
	const candidatesByDifficulty = new Map<number, PreselectedVoca[]>();
	for (const candidate of candidates) {
		if (candidate.difficultyLevel == null) continue;
		const difficultyBand = Math.round(candidate.difficultyLevel);
		const group = candidatesByDifficulty.get(difficultyBand) ?? [];
		group.push(candidate);
		candidatesByDifficulty.set(difficultyBand, group);
	}
	const selected = calculateQuizDifficultyQuotas(
		input.currentLevel,
		input.limit,
		input.challengeOffset
	).flatMap(({ difficultyLevel, count }) =>
		(candidatesByDifficulty.get(difficultyLevel) ?? []).sort(byUtilityAndDistance).slice(0, count)
	);
	const quotaSelectedVocaIds = new Set(selected.map((voca) => voca._id));
	const additional = fallback
		.filter((voca) => !quotaSelectedVocaIds.has(voca._id))
		.slice(0, input.limit - selected.length);
	const selectedVocas = [...selected, ...additional];

	if (selectedVocas.length === 0) return [];

	const selectedVocaIds = selectedVocas.map((voca) => voca._id);
	const [vocaDocuments, quizCards] = await Promise.all([
		VocaModel.find({ _id: { $in: selectedVocaIds } }).lean(),
		QuizCardModel.find({
			vocaId: { $in: selectedVocaIds },
			'examples.0': { $exists: true }
		}).lean()
	]);
	const vocaById = new Map(
		vocaDocuments.map((voca) => {
			const entity = toPojo<VocaEntity>(voca);
			return [entity._id, entity];
		})
	);
	const quizCardByVocaId = new Map(
		quizCards.map((quizCard) => [quizCard.vocaId, toPojo<QuizCardEntity>(quizCard)])
	);

	return selectedVocas.flatMap((selectedVoca) => {
		const voca = vocaById.get(selectedVoca._id);
		const quizCard = quizCardByVocaId.get(selectedVoca._id);
		return voca == null || quizCard == null ? [] : [{ voca, quizCard }];
	});
}

export async function findNewQuizCandidates(
	input: NewQuizCandidateQuery
): Promise<QuizCandidate[]> {
	if (input.limit <= 0) return [];
	if (input.learningTag == null) return selectNewQuizCandidates(input);

	const parentTag = getParentLearningTag(input.learningTag);
	const tags = parentTag == null ? [input.learningTag] : [input.learningTag, parentTag];
	const candidates: QuizCandidate[] = [];
	let excludedVocaIds = input.excludedVocaIds;
	let excludedWords = input.excludedWords ?? [];
	for (const learningTag of [...tags, undefined]) {
		const matches = await selectNewQuizCandidates({
			...input,
			learningTag,
			excludedVocaIds,
			excludedWords,
			limit: input.limit - candidates.length
		});
		candidates.push(...matches);
		if (candidates.length >= input.limit) break;
		excludedVocaIds = [...excludedVocaIds, ...matches.map(({ voca }) => voca._id)];
		excludedWords = [...excludedWords, ...matches.map(({ voca }) => voca.normalizedTargetText)];
	}
	return candidates;
}

export async function createQuizCard(quizCardData: QuizCardCreate): Promise<QuizCardEntity> {
	const document = await QuizCardModel.create(quizCardData);
	if (typeof VocaModel.updateOne === 'function') {
		await VocaModel.updateOne(
			{ _id: quizCardData.vocaId },
			{ $set: { hasExamples: quizCardData.examples.length > 0 } }
		);
	}
	return toPojo(document.toObject());
}

export async function saveQuizCard(currentQuizCard: QuizCardEntity): Promise<QuizCardEntity> {
	const { _id, createdAt: _createdAt, updatedAt: _updatedAt, ...quizCardData } = currentQuizCard;
	const document = await QuizCardModel.findOneAndUpdate(
		{ _id },
		{ $set: toPojo(quizCardData) },
		{ returnDocument: 'after' }
	).lean();

	if (document == null) {
		throw new Error(`Quiz card not found: ${_id}`);
	}

	if (typeof VocaModel.updateOne === 'function') {
		await VocaModel.updateOne(
			{ _id: currentQuizCard.vocaId },
			{ $set: { hasExamples: currentQuizCard.examples.length > 0 } }
		);
	}

	return toPojo(document);
}

export async function findQuizCardsByVocaIds(vocaIds: string[]): Promise<QuizCardEntity[]> {
	const documents = await QuizCardModel.find({ vocaId: { $in: vocaIds } }).lean();
	return documents.map(toPojo<QuizCardEntity>);
}
