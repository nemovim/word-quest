import { json } from '@sveltejs/kit';

import { parseCheckPayload } from '../payload';

import type { RequestHandler } from './$types';

import { getUserById } from '$lib/repositories/user.repository';
import { getVocaById } from '$lib/repositories/voca.repository';
import { handlePass, hurtPlayer, readExploration, rewardStudy } from '$lib/server/game';
import { NewVocaLimitError } from '$lib/service/new-voca-limit.service';
import { checkQuizAnswer, passQuizAnswer } from '$lib/usecases/quiz.usecase';

export const POST: RequestHandler = async ({ locals, request }) => {
	try {
		const { sessionId, actionId, ...payload } = await parseCheckPayload(request);
		const [exploration, word] = await Promise.all([
			readExploration(locals.user, sessionId),
			getVocaById(payload.vocaId)
		]);
		const result = await checkQuizAnswer({ ...payload, user: locals.user }, word);
		// A synonym that does not fit the sentence is a free retry: no damage.
		const combat =
			result.status === 'wrong' && result.isSynonym
				? null
				: result.status === 'correct'
					? await rewardStudy(
							await getUserById(locals.user._id),
							`${sessionId}:${actionId}`,
							sessionId,
							exploration
						)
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
				? await passQuizAnswer({ ...payload, user: locals.user }, word)
				: {};
		return json({ ...result, ...answer, status: result.status, combat });
	} catch (error) {
		if (error instanceof NewVocaLimitError) {
			return new Response(error.message, { status: 429 });
		}

		throw error;
	}
};
