import type { LanguageCode, UserId, VocaId } from '$lib/shared/types/general.type';
import type { LearningTag } from '$lib/shared/types/learning-goal.type';

export const PARTS_OF_SPEECH = {
	INTERJECTION: 'interjection',
	DETERMINER: 'determiner',
	PRONOUN: 'pronoun',
	VERB: 'verb',
	NOUN: 'noun',
	ADVERB: 'adverb',
	NUMERAL: 'numeral',
	ADJECTIVE: 'adjective'
} as const;

export type PartOfSpeech = (typeof PARTS_OF_SPEECH)[keyof typeof PARTS_OF_SPEECH];

/** Rule-based reasons a voca is excluded from learning; see scripts/classify-quiz-exclusions.ts */
export const QUIZ_EXCLUSION_RULES = {
	/** The Korean source is a bare jamo (ㄱ, ㅏ, ...). */
	JAMO: 'jamo',
	/** The target is a romanization of a Korean-only word (e.g. 구절판 → gujeolpan). */
	ROMANIZED: 'romanized',
	/** "be + past participle" whose base verb is learnable on its own. */
	PASSIVE_DERIVED: 'passive-derived',
	/** "being + adjective" nominalizations (e.g. being comical). */
	BEING_PHRASE: 'being-phrase',
	/** Made-up "-ly" adverbs missing from English dictionaries (e.g. flickeringly). */
	INVENTED_ADVERB: 'invented-adverb',
	/** "become + adjective" for Korean "X지다" when the adjective is learnable on its own. */
	BECOME_ADJECTIVE: 'become-adjective',
	/** Contains a word missing from WordNet and CMUdict even as an inflection or compound. */
	RARE_WORD: 'rare-word'
} as const;

export type QuizExclusionRule = (typeof QUIZ_EXCLUSION_RULES)[keyof typeof QUIZ_EXCLUSION_RULES];

export type VocaCreate = {
	originKey: string;
	createdByUserId?: UserId;
	sourceText: string;
	sourceDefinition: string;
	partOfSpeech: PartOfSpeech;
	targetLang: LanguageCode;
	targetText: string;
	normalizedTargetText: string;
	targetDefinition: string;
	difficultyCount?: number;
	difficultyLevel: number | null;
	utilityScore: number | null;
	scoreReviewCount?: number;
	scoreEvaluatedAt?: Date | null;
	scoreEvaluationDeferred?: boolean;
	/** A person decided the score, so batch scoring must not overwrite it. */
	scoreReviewedManually?: boolean;
	quizExcludedByReportId?: string;
	quizExclusionRule?: QuizExclusionRule;
	/** WordNet synonym lemmas and their irregular forms (lowercase); see scripts/extract-synonyms.ts */
	synonymTexts?: string[];
	synonymsUpdatedAt?: Date | null;
	hasExamples?: boolean;
	goalOnly?: boolean;
	learningTags?: LearningTag[];
};

export type VocaEntity = VocaCreate & {
	_id: VocaId;
};

export type Voca = VocaEntity;
