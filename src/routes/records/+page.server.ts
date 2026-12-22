import type { PageServerLoad } from './$types';

import { loadDashboard } from '$lib/usecases/dashboard.usecase';
export const load: PageServerLoad = async ({ locals }) => ({
	...(await loadDashboard(locals.user)),
	history: locals.user.levelHistory,
	level: locals.user.currentLevel,
	now: Date.now()
});
