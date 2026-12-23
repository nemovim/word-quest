import { fail } from '@sveltejs/kit';

import type { Actions, PageServerLoad } from './$types';

import { updateUserLearningGoal } from '$lib/repositories/user.repository';
import { loadGameView } from '$lib/server/game/combat';
import { isLearningGoal } from '$lib/shared/types/learning-goal.type';
import { loadQuizPage, parseDirectionMode } from '$lib/usecases/quiz.usecase';

export const load: PageServerLoad = async ({ locals, url }) => {
	const [quiz, game] = await Promise.all([
		loadQuizPage(locals.user, parseDirectionMode(url.searchParams.get('direction'))),
		loadGameView(locals.user)
	]);
	return {
		...quiz,
		game,
		level: locals.user.currentLevel,
		learningGoal: isLearningGoal(locals.user.learningGoal)
			? locals.user.learningGoal
			: ('all' as const)
	};
};

export const actions: Actions = {
	learningGoal: async ({ locals, request }) => {
		const learningGoal = (await request.formData()).get('learningGoal');
		if (!isLearningGoal(learningGoal)) return fail(400, { message: '학습 목표를 골라 주세요.' });

		await updateUserLearningGoal(locals.user._id, learningGoal);
		locals.user.learningGoal = learningGoal;
		return { message: null };
	}
};
