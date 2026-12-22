import { error } from '@sveltejs/kit';

import type { LearningGoal } from '$lib/shared/types/learning-goal.type';
import type { UserEntity, UserCreate } from '$lib/shared/types/user.type';

import UserModel from '$lib/models/user.model';
import { toPojo } from '$lib/shared/utils/general.util';

export async function findUserById(userId: string): Promise<UserEntity | null> {
	const raw = await UserModel.findById(userId).lean();
	return raw == null ? null : toPojo<UserEntity>(raw);
}

export async function getUserById(userId: string): Promise<UserEntity> {
	const currentUser = await findUserById(userId);

	if (currentUser == null) {
		throw new Error(`User not found: ${userId}`);
	}

	return currentUser;
}

export async function findUsersByIds(userIds: string[]): Promise<UserEntity[]> {
	const documents = await UserModel.find({ _id: { $in: userIds } }).lean();
	return documents.map(toPojo<UserEntity>);
}

type RankingUser = Pick<UserEntity, '_id' | 'currentLevel' | 'ratingCount'> & {
	rankCount?: number;
	rankScope?: string;
};
export async function findUsersForRanking(): Promise<RankingUser[]> {
	const documents = await UserModel.find(
		{},
		{ _id: 1, currentLevel: 1, ratingCount: 1, rankCount: 1, rankScope: 1 }
	)
		.sort({ currentLevel: -1, _id: 1 })
		.lean();
	return documents.map(toPojo<RankingUser>);
}

// An answer arriving during the aggregation must leave the count invalidated.
export async function cacheStudyCounts(rows: RankingUser[], scope: string) {
	if (!rows.length) return;
	await UserModel.bulkWrite(
		rows.map((row) => ({
			updateOne: {
				filter: { _id: row._id, ratingCount: row.ratingCount ?? null },
				update: { $set: { rankCount: row.rankCount, rankScope: scope } },
				timestamps: false
			}
		})),
		{ ordered: false }
	);
}

export async function createUser(userId: string, userData: UserCreate): Promise<UserEntity> {
	const document = await UserModel.create({
		_id: userId,
		...userData
	});

	return toPojo(document.toObject());
}

export async function updateUserLearningGoal(userId: string, learningGoal: LearningGoal) {
	const result = await UserModel.updateOne({ _id: userId }, { $set: { learningGoal } });
	if (result.matchedCount === 0) error(404, '사용자를 찾을 수 없어요.');
}
