import type { VocaEntity, VocaCreate } from '$lib/shared/types/voca.type';

import VocaModel from '$lib/models/voca.model';
import {
	KOREAN_LANGUAGE_CODE,
	LANGUAGE_CODES,
	MIN_RECOMMENDED_UTILITY_SCORE
} from '$lib/shared/types/general.type';
import { normalizeAnswer } from '$lib/shared/utils/answer.util';
import { toPojo } from '$lib/shared/utils/general.util';

const VOCA_SEARCH_RESULT_LIMIT = 100;
const ENGLISH_SEARCH_CHARACTER_PATTERN = /[a-z0-9]/i;
const EXCLUDED_VOCA_CACHE_TTL_MS = 60_000;
const PERMANENTLY_EXCLUDED_VOCA_FILTER = {
	$or: [
		{ quizExcludedByReportId: { $exists: true } },
		{ quizExclusionRule: { $exists: true } },
		{ utilityScore: { $type: 'number', $lt: MIN_RECOMMENDED_UTILITY_SCORE } },
		{ scoreEvaluationDeferred: true }
	]
};

let excludedVocaCache: { ids: string[]; idSet: Set<string>; expiresAt: number } | null = null;

export function clearPermanentlyExcludedVocaIdsCache(): void {
	excludedVocaCache = null;
}

export function getCachedPermanentlyExcludedVocaIds(): string[] | null {
	if (excludedVocaCache != null && Date.now() < excludedVocaCache.expiresAt) {
		return excludedVocaCache.ids;
	}
	return null;
}

export function normalizeSourceText(sourceText: string): string {
	return normalizeAnswer(sourceText, KOREAN_LANGUAGE_CODE);
}

export function normalizeTargetText(
	targetText: string,
	targetLang: VocaEntity['targetLang']
): string {
	return normalizeAnswer(targetText, targetLang);
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildTargetTextSearch(
	targetText: string,
	targetLang: VocaEntity['targetLang']
): string | RegExp {
	const normalizedTargetText = normalizeTargetText(targetText, targetLang);

	if (targetLang !== LANGUAGE_CODES.EN) {
		return normalizedTargetText;
	}

	return new RegExp(`(^|[^a-z0-9])${escapeRegExp(normalizedTargetText)}($|[^a-z0-9])`);
}

async function findVocaById(vocaId: string): Promise<VocaEntity | null> {
	const raw = await VocaModel.findById(vocaId).lean();
	return raw == null ? null : toPojo(raw);
}

export async function getVocaById(vocaId: string): Promise<VocaEntity> {
	const currentVoca = await findVocaById(vocaId);

	if (currentVoca == null) {
		throw new Error(`Voca not found: ${vocaId}`);
	}

	return currentVoca;
}

export async function findVocasBySourceText(
	targetLang: VocaEntity['targetLang'],
	sourceText: string
): Promise<VocaEntity[]> {
	const normalizedSourceText = normalizeSourceText(sourceText);
	const targetTextSearch = buildTargetTextSearch(sourceText, targetLang);
	const shouldSearchTargetText =
		targetLang !== LANGUAGE_CODES.EN || ENGLISH_SEARCH_CHARACTER_PATTERN.test(normalizedSourceText);
	const documents = await VocaModel.find({
		targetLang,
		...(shouldSearchTargetText
			? { $or: [{ sourceText: normalizedSourceText }, { normalizedTargetText: targetTextSearch }] }
			: { sourceText: normalizedSourceText })
	})
		.sort({ normalizedTargetText: 1, originKey: 1 })
		.limit(VOCA_SEARCH_RESULT_LIMIT)
		.lean();

	return documents.map(toPojo<VocaEntity>);
}

export async function findVocasByPair(
	targetLang: VocaEntity['targetLang'],
	sourceText: string,
	targetText: string
): Promise<VocaEntity[]> {
	const documents = await VocaModel.find({
		targetLang,
		sourceText: normalizeSourceText(sourceText),
		normalizedTargetText: normalizeTargetText(targetText, targetLang)
	})
		.sort({ originKey: 1 })
		.lean();

	return documents.map(toPojo<VocaEntity>);
}

/** Target texts of the other vocas registered for the same Korean word. */
export async function findOtherTargetTextsBySourceText(
	targetLang: VocaEntity['targetLang'],
	sourceText: string,
	excludedVocaId: string
): Promise<string[]> {
	const documents = await VocaModel.find(
		{ targetLang, sourceText: normalizeSourceText(sourceText), _id: { $ne: excludedVocaId } },
		{ targetText: 1 }
	)
		.limit(VOCA_SEARCH_RESULT_LIMIT)
		.lean();

	return [...new Set(documents.map((document) => String(document.targetText)))];
}

export async function createVoca(vocaData: VocaCreate): Promise<VocaEntity> {
	const document = await VocaModel.create(vocaData);
	clearPermanentlyExcludedVocaIdsCache();
	return toPojo(document.toObject());
}

export async function saveVoca(currentVoca: VocaEntity): Promise<VocaEntity> {
	const { _id, ...vocaData } = currentVoca;
	const document = await VocaModel.findOneAndUpdate(
		{ _id },
		{ $set: toPojo(vocaData) },
		{ returnDocument: 'after' }
	).lean();

	if (document == null) {
		throw new Error(`Voca not found: ${_id}`);
	}

	clearPermanentlyExcludedVocaIdsCache();
	return toPojo(document);
}

export async function updateVocaDifficultyIfCurrent(
	vocaId: string,
	currentDifficultyLevel: number,
	nextDifficultyLevel: number
): Promise<VocaEntity | null> {
	const document = await VocaModel.findOneAndUpdate(
		{ _id: vocaId, difficultyLevel: currentDifficultyLevel },
		{ $set: { difficultyLevel: nextDifficultyLevel } },
		{ returnDocument: 'after' }
	).lean();

	return document == null ? null : toPojo(document);
}

export async function findVocaByIds(vocaIds: string[]): Promise<VocaEntity[]> {
	const documents = await VocaModel.find({ _id: { $in: vocaIds } }).lean();
	return documents.map(toPojo<VocaEntity>);
}

export async function findVocaDifficultiesByIds(
	vocaIds: string[]
): Promise<Pick<VocaEntity, '_id' | 'difficultyLevel'>[]> {
	const documents = await VocaModel.find({ _id: { $in: vocaIds } })
		.select({ _id: 1, difficultyLevel: 1 })
		.lean();
	return documents.map(toPojo<Pick<VocaEntity, '_id' | 'difficultyLevel'>>);
}

export async function findPermanentlyExcludedVocaIds(vocaIds?: string[]): Promise<string[]> {
	if (vocaIds?.length === 0) return [];
	if (excludedVocaCache != null && Date.now() < excludedVocaCache.expiresAt) {
		return vocaIds == null
			? excludedVocaCache.ids
			: vocaIds.filter((id) => excludedVocaCache!.idSet.has(id));
	}
	if (vocaIds == null) {
		const excludedIds = await VocaModel.distinct('_id', PERMANENTLY_EXCLUDED_VOCA_FILTER);
		const ids = excludedIds.map(String);
		excludedVocaCache = {
			ids,
			idSet: new Set(ids),
			expiresAt: Date.now() + EXCLUDED_VOCA_CACHE_TTL_MS
		};
		return ids;
	}
	const excludedIds = await VocaModel.distinct('_id', {
		_id: { $in: vocaIds },
		...PERMANENTLY_EXCLUDED_VOCA_FILTER
	});
	return excludedIds.map(String);
}
