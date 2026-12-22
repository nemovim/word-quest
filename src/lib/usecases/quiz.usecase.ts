import { createHash } from 'node:crypto';

import { error } from '@sveltejs/kit';

import type { AnswerMemo } from '$lib/shared/types/answer-memo.type';
import type { QuizCard, QuizExample } from '$lib/shared/types/quiz-card.type';
import type { QuizEncounter, QuizPageData } from '$lib/shared/types/quiz.type';
import type { Review, ReviewCreate, ReviewEntity } from '$lib/shared/types/review.type';
import type { User } from '$lib/shared/types/user.type';
import type { Voca } from '$lib/shared/types/voca.type';

import {
	findNewQuizCandidates,
	findQuizCardByVocaId,
	findQuizCardsByVocaIds,
	type QuizCandidate
} from '$lib/repositories/quiz-card.repository';
import {
	findPendingReportedVocaIds,
	hasPendingReportForVoca
} from '$lib/repositories/quiz-report.repository';
import {
	findDueReviewGroupsByUser,
	findReviewByUserAndVoca,
	findReviewVocaIdsByUser,
	findReviewedVocasByUserDirection,
	upsertReview
} from '$lib/repositories/review.repository';
import {
	findOtherTargetTextsBySourceText,
	findHeldWords,
	findPermanentlyExcludedVocaIds,
	findVocaByIds,
	getVocaById,
	updateVocaDifficultyIfCurrent
} from '$lib/repositories/voca.repository';
import {
	lookupCmuPronunciations,
	storedCmuPronunciationToIpa
} from '$lib/server/examples/cmu-pronunciation';
import { judgeAnswer, judgeSynonymAnswer } from '$lib/services/ai-judge.service';
import { findCachedJudge, saveJudgeResult } from '$lib/services/answer-memo.service';
import { rateAnswer, ratingExperience } from '$lib/services/user.service';
import { calculateAdjustedDifficulty } from '$lib/services/voca.service';
import {
	AI_JUDGE_REASON_CODES,
	DEFAULT_QUIZ_SESSION_SIZE,
	KOREAN_LANGUAGE_CODE,
	LANGUAGE_CODES,
	MIN_RECOMMENDED_UTILITY_SCORE,
	QUIZ_DIRECTION_MODES,
	type LanguageCode,
	type QuizDirectionMode
} from '$lib/shared/types/general.type';
import {
	getAnswerInitialHint,
	getCloseAnswerDistance,
	getAnswerWordCount,
	normalizeAnswer
} from '$lib/shared/utils/answer.util';
import {
	AI_JUDGE_REASON_FALLBACK_HINTS,
	getAiJudgeReasonLabel,
	QUIZ_FEEDBACK_HINTS,
	QUIZ_FEEDBACK_REASONS
} from '$lib/shared/utils/quiz-feedback.util';
import { pickWeightedQuizExample } from '$lib/shared/utils/quiz.util';
import {
	answerScore,
	applyCorrectToReview,
	applyPassToReview,
	getNextDueAt,
	isDueReview,
	getReviewStageLabel,
	isFirstReviewResult,
	normalizeReviewStage
} from '$lib/shared/utils/review.util';
import { findSynonymCandidate } from '$lib/shared/utils/synonym-answer.util';

type QuizTarget = {
	vocaId: string;
	quizExampleId: string;
	promptLang: LanguageCode;
	answerLang: LanguageCode;
};

type QuizBaseRequest = QuizTarget & {
	user: User;
	isRetry?: boolean;
	turnId?: string;
	wrongAttempts?: number;
	onUserUpdated?: (user: User) => void;
};

type QuizWrongFeedback = {
	status: 'wrong';
	reasonCode: AnswerMemo['reasonCode'] | null;
	reasonLabel: string | null;
	hintText: string | null;
	initialHint: string;
	spellingDistance: number | null;
	canJudge: boolean;
	canRegenerate: boolean;
	canRecheck?: boolean;
	/** A synonym that does not fit the sentence: retry without penalty. */
	isSynonym: boolean;
};

type QuizSolvedFeedback = {
	status: 'correct' | 'pass';
	reasonLabel: string;
	hintText: string;
	correctAnswer: string;
	pronunciationText: string;
	pronunciationIpa?: string;
	reviewStage: number;
	nextReviewLabel: string;
	/** The accepted synonym the user typed, when it differs from the example's answer. */
	acceptedAnswer?: string;
	/** The word was due for review and answered on the first try. */
	isReviewHit?: boolean;
	isReview?: boolean;
};

type SynonymAcceptance = {
	answerText: string;
	nuanceHint: string;
};

type QuizExampleText = {
	sentenceTemplate: string;
	fillText: string;
	pronunciationText: string;
};

type QuizJudgePrompt = Pick<
	QuizEncounter,
	'answerLang' | 'answerTemplate' | 'promptTemplate' | 'promptFillText'
>;

const DIFFICULTY_UPDATE_RETRY_LIMIT = 3;

function parseLanguageCode(value: string | undefined): LanguageCode {
	if (value == null || !Object.values(LANGUAGE_CODES).includes(value as LanguageCode)) {
		throw new Error(`Invalid language code: ${value ?? ''}`);
	}

	return value as LanguageCode;
}

export function parseDirectionMode(value: string | null | undefined): QuizDirectionMode {
	return value === QUIZ_DIRECTION_MODES.TARGET_TO_KO
		? QUIZ_DIRECTION_MODES.TARGET_TO_KO
		: QUIZ_DIRECTION_MODES.KO_TO_TARGET;
}

export function parseQuizTarget(payload: {
	vocaId?: string;
	quizExampleId?: string;
	promptLang?: string;
	answerLang?: string;
}): QuizTarget {
	if (
		payload.vocaId == null ||
		payload.quizExampleId == null ||
		payload.promptLang == null ||
		payload.answerLang == null
	) {
		throw new Error('Invalid quiz request.');
	}

	return {
		vocaId: payload.vocaId,
		quizExampleId: payload.quizExampleId,
		promptLang: parseLanguageCode(payload.promptLang),
		answerLang: parseLanguageCode(payload.answerLang)
	};
}

function getDirectionPair(
	currentVoca: Voca,
	directionMode: QuizDirectionMode
): Pick<Review, 'promptLang' | 'answerLang'> {
	return directionMode === QUIZ_DIRECTION_MODES.TARGET_TO_KO
		? {
				promptLang: currentVoca.targetLang,
				answerLang: KOREAN_LANGUAGE_CODE
			}
		: {
				promptLang: KOREAN_LANGUAGE_CODE,
				answerLang: currentVoca.targetLang
			};
}

function getQuizExampleText(
	currentExample: QuizExample,
	languageCode: LanguageCode
): QuizExampleText {
	if (languageCode === KOREAN_LANGUAGE_CODE) {
		return {
			sentenceTemplate: currentExample.sourceSentenceTemplate,
			fillText: currentExample.sourceFillText,
			pronunciationText: currentExample.sourceFillText
		};
	}

	return {
		sentenceTemplate: currentExample.targetSentenceTemplate,
		fillText: currentExample.targetFillText,
		pronunciationText: currentExample.targetPronunciationText
	};
}

function assertDirectionPair(
	currentVoca: Voca,
	promptLang: LanguageCode,
	answerLang: LanguageCode
): void {
	if (promptLang === answerLang) {
		throw new Error('Prompt and answer languages must be different.');
	}

	const supportedLanguages = new Set([KOREAN_LANGUAGE_CODE, currentVoca.targetLang]);

	if (!supportedLanguages.has(promptLang) || !supportedLanguages.has(answerLang)) {
		throw new Error('Unsupported quiz direction for this voca.');
	}
}

function buildEncounter(
	currentReview: Pick<Review, 'reviewStage' | 'correctCount' | 'wrongCount'>,
	currentVoca: Voca,
	currentExample: QuizExample,
	promptLang: LanguageCode,
	answerLang: LanguageCode
): QuizEncounter {
	assertDirectionPair(currentVoca, promptLang, answerLang);
	const promptText = getQuizExampleText(currentExample, promptLang);
	const answerText = getQuizExampleText(currentExample, answerLang);

	if (currentVoca.difficultyLevel == null || currentVoca.utilityScore == null) {
		throw new Error('The voca has not been initialized by ai yet.');
	}

	return {
		vocaId: currentVoca._id,
		difficultyLevel: currentVoca.difficultyLevel,
		utilityScore: currentVoca.utilityScore,
		partOfSpeech: currentVoca.partOfSpeech,
		quizExampleId: currentExample._id,
		promptLang,
		answerLang,
		promptTemplate: promptText.sentenceTemplate,
		promptFillText: promptText.fillText,
		answerTemplate: answerText.sentenceTemplate,
		answerWordCount: getAnswerWordCount(answerText.fillText),
		reviewStage: normalizeReviewStage(currentReview.reviewStage),
		isNew: isFirstReviewResult(currentReview)
	};
}

function getQuizExample(currentQuizCard: QuizCard, quizExampleId: string): QuizExample {
	const currentExample = currentQuizCard.examples.find((example) => example._id === quizExampleId);

	if (currentExample == null) {
		throw new Error(`Quiz example not found: ${quizExampleId}`);
	}

	return currentExample;
}

function buildWrongFeedback(
	currentMemo: AnswerMemo | null,
	canJudge: boolean,
	correctAnswerText: string,
	answerText: string,
	answerLang: LanguageCode
): QuizWrongFeedback {
	return {
		status: 'wrong',
		spellingDistance: getCloseAnswerDistance(answerText, correctAnswerText, answerLang),
		reasonCode: currentMemo?.reasonCode ?? null,
		reasonLabel: getAiJudgeReasonLabel(currentMemo?.reasonCode ?? null),
		hintText: currentMemo?.hintText ?? null,
		initialHint: getAnswerInitialHint(correctAnswerText),
		canJudge,
		canRegenerate:
			currentMemo != null && !currentMemo.synonymJudged && currentMemo.retryCount === 1,
		isSynonym: false
	};
}

function buildSynonymRetryFeedback(
	currentMemo: AnswerMemo | null,
	correctAnswerText: string
): QuizWrongFeedback {
	const reasonHint = currentMemo?.hintText;
	return {
		status: 'wrong',
		spellingDistance: null,
		reasonCode: currentMemo?.reasonCode ?? null,
		reasonLabel: getAiJudgeReasonLabel(currentMemo?.reasonCode ?? null),
		hintText:
			reasonHint == null
				? QUIZ_FEEDBACK_HINTS.SYNONYM_RETRY
				: `${QUIZ_FEEDBACK_HINTS.SYNONYM_RETRY} ${reasonHint}`,
		initialHint: getAnswerInitialHint(correctAnswerText),
		canJudge: false,
		canRegenerate: false,
		isSynonym: true
	};
}

function getSynonymNuanceHint(currentMemo: AnswerMemo): string {
	return currentMemo.hintText ===
		AI_JUDGE_REASON_FALLBACK_HINTS[AI_JUDGE_REASON_CODES.ALTERNATE_ANSWER]
		? ''
		: currentMemo.hintText;
}

function buildSolvedFeedback(
	status: 'correct' | 'pass',
	nextReview: Review,
	correctAnswer: string,
	pronunciationText: string,
	pronunciationIpa?: string,
	synonym?: SynonymAcceptance
): QuizSolvedFeedback {
	if (synonym != null) {
		return {
			status,
			reasonLabel: QUIZ_FEEDBACK_REASONS.SYNONYM,
			hintText: [QUIZ_FEEDBACK_HINTS.SYNONYM, synonym.nuanceHint].filter(Boolean).join(' '),
			acceptedAnswer: synonym.answerText,
			correctAnswer,
			pronunciationText,
			...(pronunciationIpa ? { pronunciationIpa } : {}),
			reviewStage: nextReview.reviewStage,
			nextReviewLabel: getReviewStageLabel(nextReview.reviewStage)
		};
	}

	return {
		status,
		reasonLabel: status === 'correct' ? QUIZ_FEEDBACK_REASONS.CORRECT : QUIZ_FEEDBACK_REASONS.PASS,
		hintText: status === 'correct' ? QUIZ_FEEDBACK_HINTS.CORRECT : QUIZ_FEEDBACK_HINTS.PASS,
		correctAnswer,
		pronunciationText,
		...(pronunciationIpa ? { pronunciationIpa } : {}),
		reviewStage: nextReview.reviewStage,
		nextReviewLabel: getReviewStageLabel(nextReview.reviewStage)
	};
}

function getEnglishPronunciationIpa(currentVoca: Voca, example: QuizExample): string | undefined {
	if (currentVoca.targetLang !== LANGUAGE_CODES.EN) return undefined;
	if (example.targetPronunciationArpabet != null)
		return storedCmuPronunciationToIpa(example.targetPronunciationArpabet);
	// Older examples have no saved selection. A dictionary lookup is safe only
	// when every word has exactly one candidate; never guess between variants.
	const lookup = lookupCmuPronunciations(example.targetFillText);
	if (lookup.missing.length || lookup.words.some((word) => word.candidates.length !== 1))
		return undefined;
	return storedCmuPronunciationToIpa(lookup.words.map((word) => word.candidates[0]).join(' | '));
}

async function loadQuizTargetContext(request: QuizTarget, loadedVoca?: Voca) {
	const [currentVoca, currentQuizCard] = await Promise.all([
		loadedVoca ?? getVocaById(request.vocaId),
		findQuizCardByVocaId(request.vocaId)
	]);

	if (currentQuizCard == null) {
		throw new Error(`Quiz card not found for voca: ${request.vocaId}`);
	}

	const currentExample = getQuizExample(currentQuizCard, request.quizExampleId);
	assertDirectionPair(currentVoca, request.promptLang, request.answerLang);
	const promptText = getQuizExampleText(currentExample, request.promptLang);
	const answerText = getQuizExampleText(currentExample, request.answerLang);

	return {
		currentVoca,
		currentExample,
		correctAnswerText: answerText.fillText,
		judgePrompt: {
			answerLang: request.answerLang,
			answerTemplate: answerText.sentenceTemplate,
			promptTemplate: promptText.sentenceTemplate,
			promptFillText: promptText.fillText
		} satisfies QuizJudgePrompt
	};
}

async function loadQuizReview(request: QuizBaseRequest, now: Date): Promise<Review | ReviewCreate> {
	const currentReview = await findReviewByUserAndVoca(
		request.user._id,
		request.vocaId,
		request.promptLang,
		request.answerLang
	);
	return (
		currentReview ?? {
			userId: request.user._id,
			vocaId: request.vocaId,
			promptLang: request.promptLang,
			answerLang: request.answerLang,
			reviewStage: 0,
			dueAt: now.toISOString(),
			lastReviewedAt: now.toISOString(),
			correctCount: 0,
			wrongCount: 0,
			exampleScoreById: {}
		}
	);
}

async function adjustDifficultyAfterFirstResult(
	currentVoca: Voca,
	request: QuizBaseRequest,
	isCorrect: number
): Promise<void> {
	try {
		let expectedVoca = currentVoca;

		for (let attempt = 0; attempt < DIFFICULTY_UPDATE_RETRY_LIMIT; attempt += 1) {
			if (expectedVoca.difficultyLevel == null) {
				return;
			}

			const nextDifficultyLevel = calculateAdjustedDifficulty(
				expectedVoca.difficultyLevel,
				request.user.currentLevel,
				isCorrect,
				expectedVoca.difficultyCount ?? 0
			);

			const updatedVoca = await updateVocaDifficultyIfCurrent(
				expectedVoca._id,
				expectedVoca.difficultyLevel,
				nextDifficultyLevel,
				expectedVoca.difficultyCount
			);

			if (updatedVoca != null) {
				return;
			}

			expectedVoca = await getVocaById(expectedVoca._id);
		}
	} catch (error) {
		console.error('Failed to adjust voca difficulty.', error);
	}
}

async function loadUnavailableVocaIds(userId: string): Promise<string[]> {
	const [pendingReportedVocaIds, reviewVocaIds] = await Promise.all([
		findPendingReportedVocaIds(),
		findReviewVocaIdsByUser(userId)
	]);
	const permanentlyExcludedVocaIds = await findPermanentlyExcludedVocaIds(reviewVocaIds);
	return [...pendingReportedVocaIds, ...permanentlyExcludedVocaIds];
}

function buildEncountersFromReviews(
	reviews: ReviewEntity[],
	quizCardMap: Map<string, QuizCard>,
	vocaMap: Map<string, Voca>
): { encounters: QuizEncounter[]; lastQuizExampleId?: string } {
	const encounters: QuizEncounter[] = [];
	let lastQuizExampleId: string | undefined;

	for (const currentReview of reviews) {
		const currentQuizCard = quizCardMap.get(currentReview.vocaId);
		if (currentQuizCard == null || currentQuizCard.examples.length === 0) {
			continue;
		}
		const currentVoca = vocaMap.get(currentReview.vocaId);
		if (currentVoca == null) {
			continue;
		}

		const currentExample = pickWeightedQuizExample(
			currentQuizCard.examples,
			currentReview.exampleScoreById,
			currentReview.lastQuizExampleId ?? lastQuizExampleId
		);
		const encounter = buildEncounter(
			currentReview,
			currentVoca,
			currentExample,
			currentReview.promptLang,
			currentReview.answerLang
		);
		encounters.push(encounter);
		lastQuizExampleId = encounter.quizExampleId;
	}

	return { encounters, lastQuizExampleId };
}

function buildEncountersFromCandidates(
	candidates: QuizCandidate[],
	directionMode: QuizDirectionMode,
	initialLastExampleId?: string
): QuizEncounter[] {
	const encounters: QuizEncounter[] = [];
	let lastQuizExampleId = initialLastExampleId;

	for (const candidate of candidates) {
		const directionPair = getDirectionPair(candidate.voca, directionMode);
		const currentExample = pickWeightedQuizExample(
			candidate.quizCard.examples,
			{},
			lastQuizExampleId
		);
		const encounter = buildEncounter(
			{ reviewStage: 0, correctCount: 0, wrongCount: 0 },
			candidate.voca,
			currentExample,
			directionPair.promptLang,
			directionPair.answerLang
		);

		encounters.push(encounter);
		lastQuizExampleId = encounter.quizExampleId;
	}

	return encounters;
}

export async function loadQuizPage(
	currentUser: User,
	directionMode: QuizDirectionMode = QUIZ_DIRECTION_MODES.KO_TO_TARGET
): Promise<QuizPageData> {
	const now = new Date();
	const directionField =
		directionMode === QUIZ_DIRECTION_MODES.TARGET_TO_KO ? 'answerLang' : 'promptLang';
	const unavailableVocaIds = await loadUnavailableVocaIds(currentUser._id);
	const dueReviewGroups = await findDueReviewGroupsByUser(
		currentUser._id,
		directionField,
		KOREAN_LANGUAGE_CODE,
		now,
		DEFAULT_QUIZ_SESSION_SIZE,
		unavailableVocaIds
	);
	const reviewed = dueReviewGroups.reviewed.slice(0, DEFAULT_QUIZ_SESSION_SIZE);
	const reviewSlots =
		reviewed.length >= DEFAULT_QUIZ_SESSION_SIZE
			? DEFAULT_QUIZ_SESSION_SIZE - 1
			: Math.round(DEFAULT_QUIZ_SESSION_SIZE * 0.8);
	const selected = reviewed.slice(0, reviewSlots);
	const availableReviews = [
		...selected,
		...dueReviewGroups.new.slice(0, DEFAULT_QUIZ_SESSION_SIZE - selected.length)
	];
	const reserve = reviewed.slice(selected.length);
	const dueVocaIds = Array.from(
		new Set([...availableReviews, ...reserve].map((reviewItem) => reviewItem.vocaId))
	);
	const [dueQuizCards, dueVocas, reviewedVocas] = await Promise.all([
		dueVocaIds.length === 0 ? [] : findQuizCardsByVocaIds(dueVocaIds),
		dueVocaIds.length === 0 ? [] : findVocaByIds(dueVocaIds),
		availableReviews.length < DEFAULT_QUIZ_SESSION_SIZE
			? findReviewedVocasByUserDirection(currentUser._id, directionField, KOREAN_LANGUAGE_CODE)
			: null
	]);
	const quizCardMap = new Map(dueQuizCards.map((quizCard) => [quizCard.vocaId, quizCard]));
	const vocaMap = new Map(dueVocas.map((voca) => [voca._id, voca]));

	const { encounters, lastQuizExampleId } = buildEncountersFromReviews(
		availableReviews,
		quizCardMap,
		vocaMap
	);

	const candidateLimit = DEFAULT_QUIZ_SESSION_SIZE - encounters.length;
	if (candidateLimit > 0) {
		const knownVocas =
			reviewedVocas ??
			(await findReviewedVocasByUserDirection(
				currentUser._id,
				directionField,
				KOREAN_LANGUAGE_CODE
			));
		const candidates = await findNewQuizCandidates({
			currentLevel: Math.round(currentUser.currentLevel),
			challengeOffset: 1 + Math.round(2 * Math.exp(-ratingExperience(currentUser) / 10)),
			excludedVocaIds: [
				...new Set([
					...knownVocas.map(({ vocaId }) => vocaId),
					...dueVocaIds,
					...unavailableVocaIds
				])
			],
			// A word under review must not come up again as new, even once it is settled.
			excludedWords: [
				...(await findHeldWords(knownVocas)),
				...dueVocas.map(({ normalizedTargetText }) => normalizedTargetText)
			],
			limit: candidateLimit,
			...(currentUser.learningGoal == null || currentUser.learningGoal === 'all'
				? {}
				: { learningTag: currentUser.learningGoal })
		});
		encounters.push(...buildEncountersFromCandidates(candidates, directionMode, lastQuizExampleId));
	}

	if (encounters.length < DEFAULT_QUIZ_SESSION_SIZE && reserve.length) {
		const extra = buildEncountersFromReviews(reserve, quizCardMap, vocaMap);
		encounters.push(...extra.encounters.slice(0, DEFAULT_QUIZ_SESSION_SIZE - encounters.length));
	}
	return {
		directionMode,
		encounters,
		isEmpty: encounters.length === 0,
		emptyReason: encounters.length > 0 ? null : 'no-quiz'
	};
}

function toReviewCreate(
	currentReview: Review | ReviewCreate,
	lastQuizExampleId: string
): ReviewCreate {
	return {
		userId: currentReview.userId,
		vocaId: currentReview.vocaId,
		promptLang: currentReview.promptLang,
		answerLang: currentReview.answerLang,
		reviewStage: currentReview.reviewStage,
		dueAt: currentReview.dueAt,
		lastReviewedAt: currentReview.lastReviewedAt,
		lastQuizExampleId,
		correctCount: currentReview.correctCount,
		wrongCount: currentReview.wrongCount,
		exampleScoreById: currentReview.exampleScoreById
	};
}

async function assertVocaRecordable(currentVoca: Voca, vocaId: string): Promise<void> {
	if (
		'quizExcludedByReportId' in currentVoca ||
		currentVoca.quizExclusionRule != null ||
		(currentVoca.utilityScore != null &&
			currentVoca.utilityScore < MIN_RECOMMENDED_UTILITY_SCORE) ||
		currentVoca.scoreEvaluationDeferred ||
		(await hasPendingReportForVoca(vocaId))
	) {
		throw new Error('신고 처리 중이거나 퀴즈에서 제외된 단어는 학습 기록에 저장할 수 없습니다.');
	}
}

async function recordQuizResult(
	request: QuizBaseRequest,
	result: 'correct' | 'pass',
	currentVoca: Voca,
	currentExample: QuizExample,
	correctAnswerText: string,
	now: Date,
	synonym?: SynonymAcceptance
): Promise<QuizSolvedFeedback> {
	const [currentReview] = await Promise.all([
		loadQuizReview(request, now),
		assertVocaRecordable(currentVoca, request.vocaId)
	]);
	const isFirstResult = isFirstReviewResult(currentReview);

	const misses = request.wrongAttempts ?? (request.isRetry ? 1 : 0);
	const score = answerScore(result, misses);
	const isReviewHit =
		result === 'correct' &&
		misses === 0 &&
		!isFirstResult &&
		isDueReview(currentReview as Review, now);
	const nextReview =
		result === 'pass'
			? applyPassToReview(currentReview as Review, currentExample._id, now)
			: applyCorrectToReview(currentReview as Review, currentExample._id, now);
	if (result === 'correct' && misses > 0) {
		nextReview.reviewStage = Math.min(nextReview.reviewStage, misses === 1 ? 2 : 1);
		nextReview.dueAt = getNextDueAt(nextReview.reviewStage, now);
	}
	const updatedUser =
		currentVoca.difficultyLevel == null
			? request.user
			: rateAnswer(request.user, currentVoca.difficultyLevel, score, currentReview, now);
	const savedReview = await upsertReview(
		toReviewCreate(nextReview, currentExample._id),
		request.user.learningResetId ?? null,
		{ before: request.user, after: updatedUser, first: isFirstResult, turnId: request.turnId }
	);

	if (isFirstResult) {
		await adjustDifficultyAfterFirstResult(currentVoca, request, score);
	}

	request.onUserUpdated?.(updatedUser);

	const feedback = buildSolvedFeedback(
		result,
		savedReview,
		correctAnswerText,
		getQuizExampleText(currentExample, request.answerLang).pronunciationText,
		getEnglishPronunciationIpa(currentVoca, currentExample),
		synonym
	);
	return {
		...feedback,
		...(isReviewHit ? { isReviewHit } : {}),
		...(isFirstResult ? {} : { isReview: true })
	};
}

/** The synonym of the voca the answer is a form of, or null; English targets only. */
async function findAnswerSynonym(
	currentVoca: Voca,
	answerLang: LanguageCode,
	normalizedAnswerText: string,
	correctAnswerText: string
): Promise<string | null> {
	if (answerLang !== LANGUAGE_CODES.EN || currentVoca.targetLang !== LANGUAGE_CODES.EN) {
		return null;
	}

	const sameMeaningTargets = await findOtherTargetTextsBySourceText(
		currentVoca.targetLang,
		currentVoca.sourceText,
		currentVoca._id
	);

	return findSynonymCandidate(
		normalizedAnswerText,
		[...sameMeaningTargets, ...(currentVoca.synonymTexts ?? [])],
		[currentVoca.targetText, correctAnswerText]
	);
}

function getJudgeContentKey(judgePrompt: QuizJudgePrompt, correctAnswerText: string): string {
	return createHash('sha256')
		.update(JSON.stringify([judgePrompt, correctAnswerText]))
		.digest('hex');
}

async function findCurrentJudgeMemo(
	request: QuizTarget,
	normalizedAnswerText: string,
	exampleContentKey: string
): Promise<AnswerMemo | null> {
	const cachedMemo = await findCachedJudge(
		request.quizExampleId,
		request.promptLang,
		request.answerLang,
		normalizedAnswerText
	);
	return cachedMemo?.exampleContentKey != null && cachedMemo.exampleContentKey !== exampleContentKey
		? null
		: cachedMemo;
}

/** Cached or fresh contextual verdict; null when the AI call fails. */
async function judgeSynonymCandidate(
	request: QuizTarget & { answerText: string },
	judgePrompt: QuizJudgePrompt,
	correctAnswerText: string,
	normalizedAnswerText: string,
	exampleContentKey: string,
	cachedMemo: AnswerMemo | null
): Promise<AnswerMemo | null> {
	if (cachedMemo?.synonymJudged) {
		return cachedMemo;
	}

	try {
		const judgedResult = await judgeSynonymAnswer(
			judgePrompt,
			correctAnswerText,
			request.answerText
		);
		return await saveJudgeResult({
			vocaId: request.vocaId,
			quizExampleId: request.quizExampleId,
			promptLang: request.promptLang,
			answerLang: request.answerLang,
			normalizedAnswerText,
			exampleContentKey,
			...judgedResult,
			retryCount: 1,
			synonymJudged: true
		});
	} catch (error) {
		console.error('Failed to judge a synonym answer.', error);
		return null;
	}
}

type QuizAnswerRequest = QuizTarget & { answerText: string; recheck?: boolean };
type QuizAnswerVerdict =
	| { correct: true; synonym?: SynonymAcceptance }
	| { correct: false; feedback: QuizWrongFeedback; unavailable?: boolean };

async function evaluateQuizAnswer(
	request: QuizAnswerRequest,
	{ currentVoca, correctAnswerText, judgePrompt }: Awaited<ReturnType<typeof loadQuizTargetContext>>
): Promise<QuizAnswerVerdict> {
	const normalizedAnswerText = normalizeAnswer(request.answerText, request.answerLang);
	const normalizedTargetText = normalizeAnswer(correctAnswerText, request.answerLang);

	if (normalizedAnswerText === normalizedTargetText) {
		return { correct: true };
	}

	const recheck = request.recheck === true;
	const canReviewAnswer =
		request.answerLang === LANGUAGE_CODES.EN &&
		normalizedAnswerText.length > 0 &&
		request.answerText.trim().length <= 500;
	if (recheck && !canReviewAnswer) error(400, '재검토할 영어 답안을 확인해 주세요.');

	const exampleContentKey = getJudgeContentKey(judgePrompt, correctAnswerText);
	let currentMemo = await findCurrentJudgeMemo(request, normalizedAnswerText, exampleContentKey);
	const cachedAcceptance =
		currentMemo?.synonymJudged === true &&
		currentMemo.reasonCode === AI_JUDGE_REASON_CODES.ALTERNATE_ANSWER &&
		currentMemo.exampleContentKey === exampleContentKey;
	const synonym = cachedAcceptance
		? null
		: await findAnswerSynonym(
				currentVoca,
				request.answerLang,
				normalizedAnswerText,
				correctAnswerText
			);

	if (cachedAcceptance || synonym != null || recheck) {
		const synonymMemo = await judgeSynonymCandidate(
			request,
			judgePrompt,
			correctAnswerText,
			normalizedAnswerText,
			exampleContentKey,
			recheck && currentMemo?.exampleContentKey == null ? null : currentMemo
		);
		if (recheck && synonymMemo == null)
			error(503, '답안을 재검토하지 못했습니다. 다시 시도해 주세요.');

		if (synonymMemo?.reasonCode === AI_JUDGE_REASON_CODES.ALTERNATE_ANSWER) {
			return {
				correct: true,
				synonym: {
					answerText: request.answerText.trim(),
					nuanceHint: getSynonymNuanceHint(synonymMemo)
				}
			};
		}

		// A synonym in the wrong form or context is a free retry; a clearly different
		// meaning (WordNet lists every sense of a word) is graded as a normal wrong answer.
		if (synonym != null && synonymMemo?.reasonCode !== AI_JUDGE_REASON_CODES.MEANING) {
			return {
				correct: false,
				feedback: buildSynonymRetryFeedback(synonymMemo, correctAnswerText),
				unavailable: synonymMemo == null
			};
		}
		currentMemo = synonymMemo ?? currentMemo;
	}

	const canRecheck =
		canReviewAnswer &&
		(!currentMemo?.synonymJudged || (currentMemo.exampleContentKey == null && synonym == null));
	return {
		correct: false,
		feedback: {
			...buildWrongFeedback(
				currentMemo,
				currentMemo == null || (!currentMemo.synonymJudged && currentMemo.retryCount < 1),
				correctAnswerText,
				request.answerText,
				request.answerLang
			),
			...(canRecheck ? { canRecheck: true } : {})
		}
	};
}

export async function checkQuizAnswer(
	request: QuizBaseRequest & QuizAnswerRequest & { passOnWrong?: boolean },
	loadedVoca?: Voca
) {
	const now = new Date();
	const context = await loadQuizTargetContext(request, loadedVoca);
	const verdict = await evaluateQuizAnswer(request, context);
	const { currentVoca, currentExample, correctAnswerText } = context;
	if (verdict.correct)
		return recordQuizResult(
			request,
			'correct',
			currentVoca,
			currentExample,
			correctAnswerText,
			now,
			verdict.synonym
		);
	if (request.passOnWrong && !verdict.feedback.isSynonym)
		return recordQuizResult(request, 'pass', currentVoca, currentExample, correctAnswerText, now);
	return verdict.feedback;
}

export async function revealQuizAnswer(request: QuizTarget) {
	const { currentVoca, currentExample, correctAnswerText } = await loadQuizTargetContext(request);
	const pronunciationIpa = getEnglishPronunciationIpa(currentVoca, currentExample);
	return {
		correctAnswer: correctAnswerText,
		pronunciationText: getQuizExampleText(currentExample, request.answerLang).pronunciationText,
		...(pronunciationIpa ? { pronunciationIpa } : {})
	};
}

export async function passQuizAnswer(request: QuizBaseRequest, loadedVoca?: Voca) {
	const now = new Date();
	const { currentVoca, currentExample, correctAnswerText } = await loadQuizTargetContext(
		request,
		loadedVoca
	);
	return recordQuizResult(request, 'pass', currentVoca, currentExample, correctAnswerText, now);
}

export async function judgeQuizAnswer(request: {
	vocaId: string;
	quizExampleId: string;
	promptLang: LanguageCode;
	answerLang: LanguageCode;
	answerText: string;
	regenerate?: boolean;
}) {
	const { currentExample, correctAnswerText, judgePrompt } = await loadQuizTargetContext(request);
	const normalizedAnswerText = normalizeAnswer(request.answerText, request.answerLang);
	const exampleContentKey = getJudgeContentKey(judgePrompt, correctAnswerText);
	const cachedMemo = await findCurrentJudgeMemo(request, normalizedAnswerText, exampleContentKey);

	if (cachedMemo?.synonymJudged) {
		return cachedMemo.reasonCode === AI_JUDGE_REASON_CODES.MEANING
			? buildWrongFeedback(
					cachedMemo,
					false,
					correctAnswerText,
					request.answerText,
					request.answerLang
				)
			: buildSynonymRetryFeedback(cachedMemo, correctAnswerText);
	}

	if (
		cachedMemo != null &&
		(cachedMemo.retryCount >= 2 || (!request.regenerate && cachedMemo.retryCount >= 1))
	) {
		return buildWrongFeedback(
			cachedMemo,
			false,
			correctAnswerText,
			request.answerText,
			request.answerLang
		);
	}

	const judgedResult = await judgeAnswer(
		judgePrompt,
		correctAnswerText,
		request.answerText,
		cachedMemo == null
			? undefined
			: { reasonCode: cachedMemo.reasonCode, hintText: cachedMemo.hintText }
	);
	const savedMemo = await saveJudgeResult({
		vocaId: request.vocaId,
		quizExampleId: currentExample._id,
		promptLang: request.promptLang,
		answerLang: request.answerLang,
		normalizedAnswerText,
		exampleContentKey,
		...judgedResult,
		retryCount: (cachedMemo?.retryCount ?? 0) + 1,
		synonymJudged: false
	});

	return buildWrongFeedback(
		savedMemo,
		false,
		correctAnswerText,
		request.answerText,
		request.answerLang
	);
}
