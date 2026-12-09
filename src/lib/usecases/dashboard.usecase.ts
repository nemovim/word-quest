import type { DashboardSummary } from '$lib/shared/types/dashboard.type';
import type { User } from '$lib/shared/types/user.type';

import { findPendingReportedVocaIds } from '$lib/repositories/quiz-report.repository';
import {
	countStudiedVocasByUser,
	findReviewVocaIdsByUser,
	getReviewSummary
} from '$lib/repositories/review.repository';
import { findUsersForRanking } from '$lib/repositories/user.repository';
import { findPermanentlyExcludedVocaIds } from '$lib/repositories/voca.repository';
import { LONG_TERM_REVIEW_STAGE } from '$lib/shared/types/general.type';
import { getWeeklyLevelDelta } from '$lib/shared/utils/level.util';

export async function loadRanking(user: User, preloadedExcludedVocaIds?: string[]) {
	const [users, excluded] = await Promise.all([
		findUsersForRanking(),
		preloadedExcludedVocaIds != null
			? Promise.resolve(preloadedExcludedVocaIds)
			: findPermanentlyExcludedVocaIds()
	]);
	const counts = await countStudiedVocasByUser(excluded);
	const countByUser = new Map(counts.map(({ userId, count }) => [userId, count]));
	let rank = 0;
	return users.map((entry, index) => {
		if (index === 0 || entry.currentLevel !== users[index - 1].currentLevel) rank = index + 1;
		return {
			rank,
			name: entry.email.split('@')[0],
			level: entry.currentLevel,
			studiedCount: countByUser.get(entry._id) ?? 0,
			isCurrentUser: entry._id === user._id
		};
	});
}

export async function loadSummary(
	user: User,
	preloadedExcludedVocaIds?: string[]
): Promise<DashboardSummary> {
	const now = new Date();
	const [pendingReportedVocaIds, reviewVocaIds] = await Promise.all([
		findPendingReportedVocaIds(),
		findReviewVocaIdsByUser(user._id)
	]);
	let permanentlyExcludedVocaIds: string[];
	if (preloadedExcludedVocaIds != null) {
		const reviewVocaIdSet = new Set(reviewVocaIds);
		permanentlyExcludedVocaIds = preloadedExcludedVocaIds.filter((id) => reviewVocaIdSet.has(id));
	} else {
		permanentlyExcludedVocaIds = await findPermanentlyExcludedVocaIds(reviewVocaIds);
	}
	const excludedVocaIds = Array.from(
		new Set([...pendingReportedVocaIds, ...permanentlyExcludedVocaIds])
	);
	const reviewSummary = await getReviewSummary(
		user._id,
		now,
		LONG_TERM_REVIEW_STAGE,
		excludedVocaIds
	);

	return {
		...reviewSummary,
		weeklyLevelDelta: getWeeklyLevelDelta(user.currentLevel, user.levelHistory)
	};
}

export async function loadDashboard(user: User) {
	const permanentlyExcludedVocaIds = await findPermanentlyExcludedVocaIds();
	const [summary, ranking] = await Promise.all([
		loadSummary(user, permanentlyExcludedVocaIds),
		loadRanking(user, permanentlyExcludedVocaIds)
	]);
	return { summary, ranking };
}
