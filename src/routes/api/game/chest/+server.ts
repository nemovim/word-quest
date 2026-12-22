import { json, error } from '@sveltejs/kit';

import type { RequestHandler } from './$types';

import { openChests } from '$lib/server/game/combat';

const UUID = /^[0-9a-f-]{36}$/i;

export const POST: RequestHandler = async ({ locals, request }) => {
	const body = await request.json();
	if (typeof body?.id !== 'string' || !UUID.test(body.id)) error(400, '잘못된 요청이에요.');
	return json(await openChests(locals.user, body.id, body.all === true));
};
