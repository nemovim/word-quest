import { fail } from '@sveltejs/kit';

import type { Actions, PageServerLoad } from './$types';

import { countVocasWithExamples } from '$lib/repositories/quiz-card.repository';
import { getRequestUserId } from '$lib/server/auth/request-user.util';
import {
	handleCreateAction,
	handleMemorizeAction,
	handleSaveAction,
	handleSearchAction
} from '$lib/usecases/voca.usecase';

const WORD_COUNT_TTL_MS = 10 * 60 * 1000;
let wordCount = { value: 0, expiresAt: 0 };

// Counting reads every quiz card, and this load reruns after each search.
export const load: PageServerLoad = async () => {
	if (Date.now() >= wordCount.expiresAt) {
		wordCount = {
			value: await countVocasWithExamples(),
			expiresAt: Date.now() + WORD_COUNT_TTL_MS
		};
	}
	return { vocaWithExamplesCount: wordCount.value };
};

export const actions = {
	search: async ({ request }) => {
		const result = await handleSearchAction(await request.formData());

		if (!result.success) {
			return fail(result.status, result);
		}

		return result;
	},
	create: async ({ locals, request }) => {
		const result = await handleCreateAction(getRequestUserId(locals), await request.formData());

		if (!result.success) {
			return fail(result.status, result);
		}

		return result;
	},
	save: async ({ locals, request }) => {
		const result = await handleSaveAction(getRequestUserId(locals), await request.formData());

		if (!result.success) {
			return fail(result.status, result);
		}

		return result;
	},
	memorize: async ({ locals, request }) => {
		const result = await handleMemorizeAction(
			getRequestUserId(locals),
			await request.formData(),
			locals.user.learningResetId ?? null
		);

		if (!result.success) {
			return fail(result.status, result);
		}

		return result;
	}
} satisfies Actions;
