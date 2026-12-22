import { QUIZ_REPORT_ISSUES, type QuizReportIssue } from '$lib/shared/types/quiz-report.type';
import { parseQuizTarget } from '$lib/usecases/quiz.usecase';

type QuizActionPayload = {
	sessionId?: string;
	turnId?: string;
	wrongAttempts?: number;
	practice?: boolean;
	actionId?: string;
	vocaId?: string;
	quizExampleId?: string;
	promptLang?: string;
	answerLang?: string;
	answerText?: string;
	isRetry?: boolean;
	passOnWrong?: boolean;
	recheck?: boolean;
	regenerate?: boolean;
	issues?: unknown;
	details?: string;
};

function parseQuizReportIssues(value: unknown): QuizReportIssue[] {
	if (!Array.isArray(value) || value.length === 0) {
		throw new Error('Invalid quiz report issues.');
	}
	const issues = [...new Set(value)];
	if (
		issues.some(
			(issue) =>
				typeof issue !== 'string' ||
				!Object.values(QUIZ_REPORT_ISSUES).includes(issue as QuizReportIssue)
		)
	) {
		throw new Error('Invalid quiz report issues.');
	}
	return issues as QuizReportIssue[];
}

export async function parseCheckPayload(request: Request) {
	const payload = (await request.json()) as QuizActionPayload;

	if (
		typeof payload.answerText !== 'string' ||
		(payload.isRetry != null && typeof payload.isRetry !== 'boolean') ||
		(payload.passOnWrong != null && typeof payload.passOnWrong !== 'boolean') ||
		(payload.recheck != null && typeof payload.recheck !== 'boolean')
	) {
		throw new Error('Invalid quiz check request.');
	}

	return {
		...parseCombatPayload(payload),
		...parseStudyTurn(payload),
		...parseQuizTarget(payload),
		answerText: payload.answerText,
		isRetry: payload.isRetry ?? false,
		passOnWrong: payload.passOnWrong === true,
		...(payload.recheck === true ? { recheck: true } : {})
	};
}

export async function parsePassPayload(request: Request) {
	const payload = (await request.json()) as QuizActionPayload;
	return {
		...parseCombatPayload(payload),
		...parseStudyTurn(payload),
		...parseQuizTarget(payload),
		isRetry: payload.isRetry === true
	};
}

export async function parseJudgePayload(request: Request) {
	const payload = (await request.json()) as QuizActionPayload;

	if (
		typeof payload.answerText !== 'string' ||
		(payload.regenerate != null && typeof payload.regenerate !== 'boolean')
	) {
		throw new Error('Invalid quiz judge request.');
	}

	return {
		...parseQuizTarget(payload),
		answerText: payload.answerText,
		regenerate: payload.regenerate ?? false
	};
}

export async function parseReportPayload(request: Request) {
	const payload = (await request.json()) as QuizActionPayload;
	const details = typeof payload.details === 'string' ? payload.details.trim() : undefined;

	if (details != null && details.length > 500) {
		throw new Error('Quiz report details are too long.');
	}

	return {
		...parseQuizTarget(payload),
		issues: parseQuizReportIssues(payload.issues),
		details: details === '' ? undefined : details
	};
}

function parseCombatPayload({ sessionId, actionId }: QuizActionPayload) {
	if (
		typeof sessionId !== 'string' ||
		!sessionId ||
		sessionId.length > 100 ||
		typeof actionId !== 'string' ||
		!actionId ||
		actionId.length > 100
	)
		throw new Error('Invalid exploration request.');
	return { sessionId, actionId };
}

function parseStudyTurn(payload: QuizActionPayload) {
	const { wrongAttempts, turnId } = payload;
	if (
		wrongAttempts != null &&
		(!Number.isInteger(wrongAttempts) || wrongAttempts < 0 || wrongAttempts > 5)
	)
		throw new Error('Invalid retry count');
	if (turnId != null && (typeof turnId !== 'string' || !turnId || turnId.length > 100))
		throw new Error('Invalid turn');
	return { turnId: turnId ?? payload.actionId, wrongAttempts, practice: payload.practice === true };
}
