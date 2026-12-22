import type { PartOfSpeech, Voca, VocaCreate } from '$lib/shared/types/voca.type';

import { normalizeSourceText, normalizeTargetText } from '$lib/repositories/voca.repository';
import { MAX_LEVEL, MIN_LEVEL } from '$lib/shared/types/general.type';
import { normalizeApostrophes } from '$lib/shared/utils/english-text.util';
import { clampNumber } from '$lib/shared/utils/general.util';
import { getExpectedMastery } from '$lib/shared/utils/level.util';

const DIFFICULTY_LEARNING_RATE = 0.45;
const MIN_DIFFICULTY_LEARNING_RATE = 0.02;
const DIFFICULTY_INITIAL_DAMPING = 8;
const DIFFICULTY_DECAY_EXPONENT = 0.6;

type CustomVocaInput = {
	originKey: string;
	createdByUserId?: string;
	sourceText: string;
	sourceDefinition: string;
	partOfSpeech: PartOfSpeech;
	targetLang: Voca['targetLang'];
	targetText: string;
	targetDefinition: string;
	difficultyLevel: number | null;
	utilityScore: number | null;
};

export function buildCustomVocaCreate(input: CustomVocaInput): VocaCreate {
	return {
		originKey: input.originKey,
		createdByUserId: input.createdByUserId,
		sourceText: normalizeSourceText(input.sourceText),
		sourceDefinition: input.sourceDefinition,
		partOfSpeech: input.partOfSpeech,
		targetLang: input.targetLang,
		targetText: normalizeApostrophes(input.targetText),
		normalizedTargetText: normalizeTargetText(input.targetText, input.targetLang),
		targetDefinition: input.targetDefinition,
		difficultyLevel: input.difficultyLevel,
		utilityScore: input.utilityScore
	};
}

export function applyGeneratedMetadata(
	currentVoca: Voca,
	difficultyLevel: number,
	utilityScore: number
): Voca {
	return {
		...currentVoca,
		difficultyLevel: currentVoca.difficultyLevel ?? difficultyLevel,
		utilityScore: currentVoca.utilityScore ?? utilityScore
	};
}

function roundDifficulty(value: number) {
	return Math.round(value * 1e6) / 1e6;
}
export function calculateAdjustedDifficulty(
	currentDifficultyLevel: number,
	userLevel: number,
	isCorrect: boolean | number,
	previousSampleCount: number
): number {
	const expectedCorrectRate = getExpectedMastery(userLevel, currentDifficultyLevel);
	const actualResult = Number(isCorrect);
	const learningRate = Math.max(
		MIN_DIFFICULTY_LEARNING_RATE,
		DIFFICULTY_LEARNING_RATE /
			Math.pow(
				Math.max(0, previousSampleCount) + DIFFICULTY_INITIAL_DAMPING,
				DIFFICULTY_DECAY_EXPONENT
			)
	);

	return roundDifficulty(
		clampNumber(
			currentDifficultyLevel + learningRate * (expectedCorrectRate - actualResult),
			MIN_LEVEL,
			MAX_LEVEL
		)
	);
}
