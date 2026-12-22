import { json } from '@sveltejs/kit';

import { parseCheckPayload } from '../payload';

import type { RequestHandler } from './$types';

import { getVocaById } from '$lib/repositories/voca.repository';
import { handlePass, hurtPlayer, readExploration, rewardStudy } from '$lib/server/game/combat';
import { NewVocaLimitError } from '$lib/services/new-voca-limit.service';
import { checkQuizAnswer, passQuizAnswer } from '$lib/usecases/quiz.usecase';

export const POST: RequestHandler = async ({ locals, request }) => {
	try {
		const { sessionId, actionId, practice, ...payload } = await parseCheckPayload(request);
		const [exploration, word] = await Promise.all([
			readExploration(locals.user, sessionId, practice),
			getVocaById(payload.vocaId)
		]);
		let latestUser = locals.user;
		const result = await checkQuizAnswer(
			{
				...payload,
				user: locals.user,
				onUserUpdated: (updatedUser) => {
					latestUser = updatedUser;
				}
			},
			word
		);
		// A synonym that does not fit the sentence is a free retry: no damage.
		const combat =
			practice || (result.status === 'wrong' && result.isSynonym)
				? null
				: result.status === 'correct'
					? await rewardStudy(latestUser, `${sessionId}:${actionId}`, sessionId, exploration)
					: result.status === 'pass'
						? await handlePass(
								locals.user,
								`${sessionId}:${actionId}`,
								word.difficultyLevel ?? 1,
								sessionId,
								exploration
							)
						: await hurtPlayer(
								locals.user,
								sessionId,
								actionId,
								word.difficultyLevel ?? 1,
								exploration
							);
		const answer =
			result.status === 'wrong' && combat?.player?.hp === 0
				? await passQuizAnswer(
						{
							...payload,
							user: locals.user,
							onUserUpdated: (user) => {
								latestUser = user;
							}
						},
						word
					)
				: {};
		return json({
			level: latestUser.currentLevel,
			...result,
			...answer,
			status: result.status,
			combat
		});
	} catch (error) {
		if (error instanceof NewVocaLimitError) {
			return new Response(error.message, { status: 429 });
		}

		throw error;
	}
};
