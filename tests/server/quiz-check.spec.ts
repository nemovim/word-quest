import { expect, it, vi } from 'vitest';

import { POST } from '../../src/routes/api/quiz/check/+server';
import { makeUser, makeVoca } from '../helpers/factories';

import { getVocaById } from '$lib/repositories/voca.repository';
import { handlePass, hurtPlayer, readExploration, rewardStudy } from '$lib/server/game/combat';
import { checkQuizAnswer, passQuizAnswer } from '$lib/usecases/quiz.usecase';

vi.mock('$lib/repositories/voca.repository', () => ({ getVocaById: vi.fn() }));
vi.mock('$lib/server/game/combat', () => ({
	readExploration: vi.fn(),
	handlePass: vi.fn(),
	hurtPlayer: vi.fn(),
	rewardStudy: vi.fn()
}));
vi.mock('$lib/usecases/quiz.usecase', async (importOriginal) => ({
	...(await importOriginal<typeof import('$lib/usecases/quiz.usecase')>()),
	checkQuizAnswer: vi.fn(),
	passQuizAnswer: vi.fn()
}));

it('applies only the manual-pass penalty when the final answer is wrong', async () => {
	const user = makeUser();
	const word = makeVoca();
	const exploration = {} as Awaited<ReturnType<typeof readExploration>>;
	vi.mocked(readExploration).mockResolvedValue(exploration);
	vi.mocked(getVocaById).mockResolvedValue(word);
	vi.mocked(checkQuizAnswer).mockResolvedValue({
		status: 'pass',
		correctAnswer: 'apple'
	} as Awaited<ReturnType<typeof checkQuizAnswer>>);
	vi.mocked(handlePass).mockResolvedValue({
		reward: { playerDamage: 12 }
	} as Awaited<ReturnType<typeof handlePass>>);
	const request = new Request('http://localhost/api/quiz/check', {
		method: 'POST',
		body: JSON.stringify({
			sessionId: 'session',
			actionId: 'attempt',
			vocaId: word._id,
			quizExampleId: 'example-1',
			promptLang: 'ko',
			answerLang: 'en',
			answerText: 'pear',
			isRetry: true,
			passOnWrong: true
		})
	});

	const response = await POST({ locals: { user }, request } as Parameters<typeof POST>[0]);

	expect(await response.json()).toMatchObject({
		status: 'pass',
		combat: { reward: { playerDamage: 12 } }
	});
	expect(handlePass).toHaveBeenCalledExactlyOnceWith(
		user,
		'session:attempt',
		word.difficultyLevel,
		'session',
		exploration
	);
	expect(hurtPlayer).not.toHaveBeenCalled();
	expect(rewardStudy).not.toHaveBeenCalled();
});

it('records a final miss when the player runs out of health', async () => {
	const user = makeUser();
	const word = makeVoca();
	vi.mocked(readExploration).mockResolvedValue({} as Awaited<ReturnType<typeof readExploration>>);
	vi.mocked(getVocaById).mockResolvedValue(word);
	vi.mocked(checkQuizAnswer).mockResolvedValue({ status: 'wrong' } as Awaited<
		ReturnType<typeof checkQuizAnswer>
	>);
	vi.mocked(hurtPlayer).mockResolvedValue({ player: { hp: 0 } } as Awaited<
		ReturnType<typeof hurtPlayer>
	>);
	vi.mocked(passQuizAnswer).mockResolvedValue({ status: 'pass', correctAnswer: 'apple' } as Awaited<
		ReturnType<typeof passQuizAnswer>
	>);
	const request = new Request('http://localhost/api/quiz/check', {
		method: 'POST',
		body: JSON.stringify({
			sessionId: 'session',
			actionId: 'attempt',
			vocaId: word._id,
			quizExampleId: 'example-1',
			promptLang: 'ko',
			answerLang: 'en',
			answerText: 'pear'
		})
	});
	const response = await POST({ locals: { user }, request } as Parameters<typeof POST>[0]);
	expect(await response.json()).toMatchObject({ status: 'wrong', correctAnswer: 'apple' });
	expect(passQuizAnswer).toHaveBeenCalledOnce();
});

it('passes an explicit recheck through the standard correct-answer reward path', async () => {
	vi.clearAllMocks();
	const user = makeUser();
	const word = makeVoca();
	const exploration = {} as Awaited<ReturnType<typeof readExploration>>;
	vi.mocked(readExploration).mockResolvedValue(exploration);
	vi.mocked(getVocaById).mockResolvedValue(word);
	vi.mocked(checkQuizAnswer).mockResolvedValue({
		status: 'correct',
		acceptedAnswer: 'pome',
		isReviewHit: true,
		isReview: true
	} as Awaited<ReturnType<typeof checkQuizAnswer>>);
	vi.mocked(rewardStudy).mockResolvedValue({} as Awaited<ReturnType<typeof rewardStudy>>);
	const request = new Request('http://localhost/api/quiz/check', {
		method: 'POST',
		body: JSON.stringify({
			sessionId: 'session',
			actionId: 'attempt',
			vocaId: word._id,
			quizExampleId: 'example-1',
			promptLang: 'ko',
			answerLang: 'en',
			answerText: 'pome',
			recheck: true
		})
	});

	const response = await POST({ locals: { user }, request } as Parameters<typeof POST>[0]);

	expect(await response.json()).toMatchObject({ status: 'correct', acceptedAnswer: 'pome' });
	expect(checkQuizAnswer).toHaveBeenCalledWith(expect.objectContaining({ recheck: true }), word);
	expect(rewardStudy).toHaveBeenCalledExactlyOnceWith(
		user,
		'session:attempt',
		'session',
		exploration,
		true,
		true
	);
	expect(hurtPlayer).not.toHaveBeenCalled();
});

it('records practice without dealing damage or issuing rewards', async () => {
	vi.clearAllMocks();
	const user = makeUser();
	vi.mocked(getVocaById).mockResolvedValue(makeVoca());
	vi.mocked(checkQuizAnswer).mockResolvedValue({ status: 'correct' } as Awaited<
		ReturnType<typeof checkQuizAnswer>
	>);
	const request = new Request('http://localhost/api/quiz/check', {
		method: 'POST',
		body: JSON.stringify({
			sessionId: 'rest',
			actionId: 'a',
			turnId: 'turn',
			practice: true,
			vocaId: 'voca-1',
			quizExampleId: 'example-1',
			promptLang: 'ko',
			answerLang: 'en',
			answerText: 'apple'
		})
	});
	const response = await POST({ locals: { user }, request } as Parameters<typeof POST>[0]);
	expect(await response.json()).toMatchObject({ combat: null, status: 'correct' });
	expect(readExploration).toHaveBeenCalledWith(user, 'rest', true, undefined);
	expect(rewardStudy).not.toHaveBeenCalled();
	expect(hurtPlayer).not.toHaveBeenCalled();
});

it.each([
	['keeps the answer hidden while the fatal miss can be rechecked', false, true, 0],
	['reveals the answer without new damage once the recheck is rejected', true, undefined, 1]
])('%s', async (_name, recheck, canRecheck, passes) => {
	vi.clearAllMocks();
	const user = makeUser();
	vi.mocked(readExploration).mockResolvedValue({
		state: { player: { hp: recheck ? 0 : 1 } }
	} as Awaited<ReturnType<typeof readExploration>>);
	vi.mocked(getVocaById).mockResolvedValue(makeVoca());
	vi.mocked(checkQuizAnswer).mockResolvedValue({ status: 'wrong', canRecheck } as Awaited<
		ReturnType<typeof checkQuizAnswer>
	>);
	vi.mocked(hurtPlayer).mockResolvedValue({ player: { hp: 0 } } as Awaited<
		ReturnType<typeof hurtPlayer>
	>);
	vi.mocked(passQuizAnswer).mockResolvedValue({ status: 'pass', correctAnswer: 'apple' } as Awaited<
		ReturnType<typeof passQuizAnswer>
	>);
	const request = new Request('http://localhost/api/quiz/check', {
		method: 'POST',
		body: JSON.stringify({
			sessionId: 'session',
			actionId: 'attempt',
			vocaId: 'voca-1',
			quizExampleId: 'example-1',
			promptLang: 'ko',
			answerLang: 'en',
			answerText: 'pear',
			recheck
		})
	});
	const response = await POST({ locals: { user }, request } as Parameters<typeof POST>[0]);
	const body = await response.json();
	expect(body.status).toBe('wrong');
	expect(body.correctAnswer).toBe(passes ? 'apple' : undefined);
	expect(passQuizAnswer).toHaveBeenCalledTimes(passes);
	expect(hurtPlayer).toHaveBeenCalledTimes(recheck ? 0 : 1);
});
