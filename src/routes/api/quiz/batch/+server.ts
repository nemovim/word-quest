import { json } from '@sveltejs/kit';

import type { RequestHandler } from './$types';

import { readExploration, beginExploration, refreshPlayer } from '$lib/server/game/combat';
import { loadQuizPage, parseDirectionMode } from '$lib/usecases/quiz.usecase';

export const POST: RequestHandler = async ({ locals, request }) => {
	const body = await request.json();
	if (body.start === true) return json(await beginExploration(locals.user));
	if (body.health === true) return json(await refreshPlayer(locals.user, body.sessionId));
	const [quizPage] = await Promise.all([
		loadQuizPage(locals.user, parseDirectionMode(body.direction)),
		readExploration(locals.user, body.sessionId, body.practice === true)
	]);
	return json(quizPage);
};
