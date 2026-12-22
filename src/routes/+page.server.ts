import type { PageServerLoad } from './$types';

import { loadGameView } from '$lib/server/game/combat';
import { loadSummary } from '$lib/usecases/dashboard.usecase';
export const load: PageServerLoad = async ({ locals }) => {
	const [game, summary] = await Promise.all([loadGameView(locals.user), loadSummary(locals.user)]);
	return { user: locals.user, game, summary };
};
