import { createHash } from 'node:crypto';

import type { DashboardSummary } from '$lib/shared/types/dashboard.type';
import type { User } from '$lib/shared/types/user.type';

import { findPendingReportedVocaIds } from '$lib/repositories/quiz-report.repository';
import {
	countStudiedVocasByUser,
	findReviewedVocaIds,
	findReviewVocaIdsByUser,
	getReviewSummary
} from '$lib/repositories/review.repository';
import { cacheStudyCounts, findUsersForRanking } from '$lib/repositories/user.repository';
import { findPermanentlyExcludedVocaIds } from '$lib/repositories/voca.repository';
import { LONG_TERM_REVIEW_STAGE } from '$lib/shared/types/general.type';
import { displayLevel, getWeeklyLevelDelta } from '$lib/shared/utils/level.util';

let refreshed = 0;
let leaderboard: Awaited<ReturnType<typeof findUsersForRanking>> = [];
async function refreshRanking() {
	const [users, excluded] = await Promise.all([
		findUsersForRanking(),
		findReviewedVocaIds().then(findPermanentlyExcludedVocaIds)
	]);
	const scope = createHash('sha256')
		.update(JSON.stringify([...excluded].sort()))
		.digest('hex')
		.slice(0, 16);
	const missing = users.filter((u) => u.rankScope !== scope || u.rankCount == null);
	for (let i = 0; i < missing.length; i += 500) {
		const batch = missing.slice(i, i + 500);
		const results = await countStudiedVocasByUser(
			excluded,
			batch.map((u) => u._id)
		);
		const byId = new Map(results.map((row) => [row.userId, row.count]));
		for (const user of batch) user.rankCount = byId.get(user._id) ?? 0;
		await cacheStudyCounts(batch, scope);
	}
	leaderboard = users.filter((u) => (u.rankCount ?? 0) >= 10);
	refreshed = Date.now();
}
let refreshing: Promise<void> | undefined;
export async function loadRanking(user: User) {
	if (Date.now() - refreshed >= 60000) {
		refreshing ??= refreshRanking().finally(() => {
			refreshing = undefined;
		});
		await refreshing;
	}
	let rank = 0,
		lastLevel = -1;
	// Keep the viewer's own level fresh without changing the shared cached ordering.
	let eligible = leaderboard;
	const viewer = leaderboard.find((entry) => entry._id === user._id);
	if (viewer && viewer.currentLevel !== user.currentLevel) {
		eligible = leaderboard.filter((entry) => entry !== viewer);
		const position = eligible.findIndex((entry) => entry.currentLevel < user.currentLevel);
		eligible.splice(position < 0 ? eligible.length : position, 0, {
			...viewer,
			currentLevel: user.currentLevel
		});
	}
	const index = eligible.findIndex((entry) => entry._id === user._id);
	return eligible.flatMap((entry, i) => {
		const level = displayLevel(entry.currentLevel);
		if (level !== lastLevel) rank = i + 1;
		lastLevel = level;
		if (i >= 10 && Math.abs(i - index) > 2) return [];
		const tag = createHash('sha256').update(entry._id).digest('hex').slice(0, 6).toUpperCase();
		return [
			{
				rank,
				name: '모험가 ' + tag,
				level,
				studiedCount: entry.rankCount ?? 0,
				isCurrentUser: i === index
			}
		];
	});
}
export async function loadSummary(user: User): Promise<DashboardSummary> {
	const now = new Date();
	const [pendingReportedVocaIds, reviewVocaIds] = await Promise.all([
		findPendingReportedVocaIds(),
		findReviewVocaIdsByUser(user._id)
	]);
	const permanentlyExcludedVocaIds = await findPermanentlyExcludedVocaIds(reviewVocaIds);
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
	const [summary, ranking] = await Promise.all([loadSummary(user), loadRanking(user)]);
	return { summary, ranking };
}
