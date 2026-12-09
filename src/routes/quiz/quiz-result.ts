export type QuizAnswerReview = 'new' | 'previous';

export type WrongResult = {
	correctAnswer?: string;
	pronunciationText?: string;
	pronunciationIpa?: string;
	status: 'wrong';
	reasonCode: string | null;
	reasonLabel: string | null;
	hintText: string | null;
	initialHint: string;
	spellingDistance?: number | null;
	canJudge: boolean;
	canRegenerate: boolean;
	canRecheck?: boolean;
	isSynonym?: boolean;
};

export type SolvedResult = {
	status: 'correct' | 'pass';
	reasonLabel: string;
	hintText: string;
	correctAnswer: string;
	pronunciationText: string;
	pronunciationIpa?: string;
	reviewStage: number;
	nextReviewLabel: string;
	acceptedAnswer?: string;
};

export type QuizResult = WrongResult | SolvedResult;
