export const LEARNING_GOALS = {
	all: '전체 어휘',
	everyday: '일상',
	speaking: '말하기',
	writing: '글쓰기',
	academic: '학술 일반',
	statistics: '통계',
	computing: '컴퓨터과학',
	business: '업무',
	toeic: 'TOEIC'
} as const;

export type LearningGoal = keyof typeof LEARNING_GOALS;
export type LearningTag = Exclude<LearningGoal, 'all'>;

export const LEARNING_GOAL_OPTIONS = {
	general: ['all', 'everyday', 'speaking', 'writing', 'business'],
	academic: ['academic', 'statistics', 'computing'],
	exams: ['toeic']
} as const satisfies Record<string, readonly LearningGoal[]>;

export function getParentLearningTag(tag: LearningTag): LearningTag | undefined {
	return tag === 'statistics' || tag === 'computing' ? 'academic' : undefined;
}

export function isLearningGoal(value: unknown): value is LearningGoal {
	return typeof value === 'string' && Object.hasOwn(LEARNING_GOALS, value);
}
