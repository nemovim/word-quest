import type { UserId } from '$lib/shared/types/general.type';
import type { LearningGoal } from '$lib/shared/types/learning-goal.type';

export type UserLevelHistory = {
	level: number;
	recordedAt: string;
};

export type UserCreate = {
	email: string;
	name: string;
	ratingCount?: number;
	currentLevel: number;
	startingLevel?: number;
	learningGoal?: LearningGoal;
	learningResetId?: string;
	levelHistory: UserLevelHistory[];
};

export type UserEntity = UserCreate & {
	_id: UserId;
	createdAt: string;
	updatedAt: string;
};

export type User = UserEntity;
