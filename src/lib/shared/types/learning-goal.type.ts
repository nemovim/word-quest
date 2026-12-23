const TOPIC_GOALS = {
	everyday: '일상 회화',
	travel: '여행',
	writing: '글쓰기',
	business: '업무',
	academic: '학술',
	news: '뉴스·시사',
	computing: 'IT·개발'
} as const;

const EXAM_GOALS = {
	toeic: 'TOEIC',
	csat: '수능',
	toefl: 'TOEFL·IELTS'
} as const;

export const LEARNING_GOALS = { all: '전체 어휘', ...TOPIC_GOALS, ...EXAM_GOALS } as const;

/** Goals as the picker shows them, one labelled row each. */
export const LEARNING_GOAL_GROUPS = { 분야: TOPIC_GOALS, 시험: EXAM_GOALS } as const;

export type LearningGoal = keyof typeof LEARNING_GOALS;

/** A word can carry the tag of every goal it suits. */
export type LearningTag = Exclude<LearningGoal, 'all'>;

export const LEARNING_TAGS = Object.keys({ ...TOPIC_GOALS, ...EXAM_GOALS }) as LearningTag[];

export function isLearningGoal(value: unknown): value is LearningGoal {
	return typeof value === 'string' && Object.hasOwn(LEARNING_GOALS, value);
}
