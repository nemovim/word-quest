import { json } from '@sveltejs/kit';

import { parsePassPayload } from '../payload';

import type { RequestHandler } from './$types';

import { getVocaById } from '$lib/repositories/voca.repository';
import { handlePass, readExploration } from '$lib/server/game/combat';
import { NewVocaLimitError } from '$lib/services/new-voca-limit.service';
import { passQuizAnswer } from '$lib/usecases/quiz.usecase';

export const POST: RequestHandler = async ({ locals, request }) => {
	try {
		const { sessionId, actionId, practice, ...payload } = await parsePassPayload(request);
		const [exploration, word] = await Promise.all([
			readExploration(locals.user, sessionId, practice),
			getVocaById(payload.vocaId)
		]);
		let latestUser = locals.user;
		const result = await passQuizAnswer(
			{
				...payload,
				user: locals.user,
				onUserUpdated: (user) => {
					latestUser = user;
				}
			},
			word
		);
		const combat = practice
			? null
			: await handlePass(
					locals.user,
					`${sessionId}:${actionId}`,
					word.difficultyLevel ?? 1,
					sessionId,
					exploration
				);
		return json({ level: latestUser.currentLevel, ...result, combat });
	} catch (error) {
		if (error instanceof NewVocaLimitError) {
			return new Response(error.message, { status: 429 });
		}

		throw error;
	}
};
