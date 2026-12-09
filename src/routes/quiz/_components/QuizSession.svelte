<script lang="ts">
	import { onMount, onDestroy } from 'svelte';

	import DungeonStatus from './DungeonStatus.svelte';
	import QuizHeader from './QuizHeader.svelte';
	import QuizPrompt from './QuizPrompt.svelte';
	import QuizSolvedPanel from './QuizSolvedPanel.svelte';

	import type { BattleView, CombatUpdate, PlayerHealth } from '$lib/shared/types/combat.type';
	import type { QuizReportIssue } from '$lib/shared/types/quiz-report.type';
	import type { QuizEncounter, QuizPageData } from '$lib/shared/types/quiz.type';
	import type { QuizResult, SolvedResult, WrongResult } from '../quiz-result';

	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { splitQuizTemplate } from '$lib/shared/utils/answer.util';

	let {
		pageData,
		game
	}: {
		pageData: QuizPageData;
		game: {
			revision: number;
			serverNow: number;
			player?: PlayerHealth;
			attack: number;
			comboRate: number;
			comboCount: number;
			gold: number;
			iron: number;
			stones: number;
			silver?: number;
			hitGold?: number;
			battle: BattleView;
		};
	} = $props();
	let combat = $state<CombatUpdate | null>(null);

	function applyCombat(value: CombatUpdate) {
		if (value.revision >= (combat?.revision ?? game.revision)) combat = value;
	}

	let remainingQueue = $state<QuizEncounter[]>([]);
	let loading = $state(true);
	let now = $state(Date.now());
	let serverClockOffset = 0;
	const player = $derived(combat?.player ?? game.player);
	const exhausted = $derived(player?.hp === 0);
	const recoverySeconds = $derived(Math.max(0, Math.ceil(((player?.recoverAt ?? 0) - now) / 1000)));
	let pollTimer: ReturnType<typeof setTimeout> | undefined;
	let alive = true;
	let turnId = $state('');
	let currentEncounter = $state<QuizEncounter | null>(null);
	let result = $state<QuizResult | null>(null);
	const answerParts = $derived(
		currentEncounter ? splitQuizTemplate(currentEncounter.answerTemplate) : null
	);
	const finalAnswer = $derived(result?.correctAnswer ?? '');
	let isSubmitting = $state(false);
	let errorMessage = $state('');
	// An exact or plain wrong check returns quickly; a slow one is an AI synonym verdict.
	const SLOW_CHECK = { message: '비슷한 뜻의 단어인지 AI에게 확인하는 중이에요…', afterMs: 600 };
	const SLOW_JUDGE = { message: 'AI에게 이유를 묻는 중이에요…', afterMs: 0 };
	/** Shown while a slow request is still running (e.g. an AI synonym verdict). */
	let pendingMessage = $state('');

	let isRetrying = $state(false);

	const solvedResult = $derived.by<SolvedResult | null>(() =>
		result?.status === 'wrong' ? null : result
	);
	const wrongResult = $derived.by<WrongResult | null>(() =>
		result?.status === 'wrong' ? result : null
	);

	onMount(() => {
		serverClockOffset = game.serverNow - Date.now();
		now = Date.now() + serverClockOffset;
		void (async () => {
			try {
				if (!player || player.hp <= 0) {
					if (player?.recoverAt && player.recoverAt > now) {
						loading = false;
						return;
					}
					const started = await postQuiz<CombatUpdate>('/api/quiz/batch', { start: true });
					if (!alive) return;
					applyCombat(started);
				}
				remainingQueue = [...pageData.encounters];
				await moveToNextEncounter();
			} catch (error) {
				errorMessage =
					error instanceof Error ? error.message : '탐험을 시작하지 못했어요. 새로고침해 주세요.';
				loading = false;
			}
		})();
	});
	onDestroy(() => {
		alive = false;
		clearTimeout(pollTimer);
	});
	onMount(() => {
		let refreshing = false;
		let lastRefreshAt = 0;
		const timer = setInterval(async () => {
			now = Date.now() + serverClockOffset;
			const currentPlayer = player;
			if (
				refreshing ||
				isSubmitting ||
				loading ||
				document.hidden ||
				!currentPlayer ||
				currentPlayer.hp <= 0 ||
				currentPlayer.hp >= currentPlayer.maxHp ||
				(currentPlayer.healedAt != null && now - currentPlayer.healedAt < 60000) ||
				now - lastRefreshAt < 15000
			)
				return;
			refreshing = true;
			lastRefreshAt = now;
			try {
				const updated = await postQuiz<CombatUpdate>('/api/quiz/batch', {
					health: true,
					sessionId: currentPlayer.id
				});
				if (alive) applyCombat(updated);
			} catch {
				// The next combat request also applies elapsed recovery time.
			} finally {
				refreshing = false;
			}
		}, 1000);
		return () => clearInterval(timer);
	});
	async function loadMore() {
		if (loading || player?.hp === 0) return;
		loading = true;
		clearTimeout(pollTimer);
		try {
			if (!player) applyCombat(await postQuiz<CombatUpdate>('/api/quiz/batch', { start: true }));
			const next = await postQuiz<QuizPageData>('/api/quiz/batch', {
				sessionId: player?.id,
				direction: pageData.directionMode
			});
			if (!alive) return;
			remainingQueue = next.encounters;
			currentEncounter = remainingQueue.shift() ?? null;
			turnId = crypto.randomUUID();
			errorMessage = '';
		} catch (error) {
			errorMessage = error instanceof Error ? error.message : '문제를 불러오지 못했어요.';
		} finally {
			loading = false;
		}
		if (alive && !currentEncounter)
			pollTimer = setTimeout(() => {
				void loadMore();
			}, 60000);
	}
	function resetTurn(): void {
		result = null;
		errorMessage = '';
	}

	async function moveToNextEncounter(): Promise<void> {
		if (player?.hp === 0) return;
		resetTurn();
		isRetrying = false;
		turnId = crypto.randomUUID();
		currentEncounter = remainingQueue.shift() ?? null;
		loading = false;
		if (!currentEncounter) await loadMore();
	}
	function removeEncounterFromQueues(vocaId: string): void {
		remainingQueue = remainingQueue.filter((encounter) => encounter.vocaId !== vocaId);
	}

	function getBasePayload(encounter: QuizEncounter) {
		return {
			sessionId: player?.id,
			actionId: turnId,
			vocaId: encounter.vocaId,
			quizExampleId: encounter.quizExampleId,
			promptLang: encounter.promptLang,
			answerLang: encounter.answerLang
		};
	}

	async function postQuiz<T>(
		path:
			| '/api/quiz/batch'
			| '/api/quiz/check'
			| '/api/quiz/pass'
			| '/api/quiz/judge'
			| '/api/quiz/report',
		payload: unknown
	): Promise<T> {
		const response = await fetch(path, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(payload)
		});

		if (!response.ok) {
			const text = await response.text();
			let message = text;
			try {
				message = JSON.parse(text).message ?? text;
			} catch {
				/* Plain text errors are also supported. */
			}
			throw new Error(message || '요청을 처리하지 못했습니다.');
		}

		return (await response.json()) as T;
	}

	async function runSubmission<T>(
		fallbackMessage: string,
		task: () => Promise<T>,
		slow?: { message: string; afterMs: number }
	): Promise<T> {
		isSubmitting = true;
		errorMessage = '';
		const slowTimer =
			slow == null ? null : setTimeout(() => (pendingMessage = slow.message), slow.afterMs);

		try {
			return await task();
		} catch (error) {
			errorMessage = error instanceof Error ? error.message : fallbackMessage;
			throw error;
		} finally {
			if (slowTimer != null) clearTimeout(slowTimer);
			pendingMessage = '';
			isSubmitting = false;
		}
	}

	async function checkAnswer(answerText: string, passOnWrong: boolean): Promise<QuizResult> {
		if (currentEncounter == null || player?.hp === 0) {
			throw new Error('풀고 있는 문제가 없습니다.');
		}

		const encounter = currentEncounter;

		return runSubmission(
			'정답을 확인하지 못했습니다.',
			async () => {
				const response = await postQuiz<QuizResult & { combat: CombatUpdate | null }>(
					'/api/quiz/check',
					{
						...getBasePayload(encounter),
						answerText,
						passOnWrong,
						actionId: crypto.randomUUID(),
						isRetry: isRetrying
					}
				);
				result = response;
				if (response.status === 'wrong' && !response.isSynonym) isRetrying = true;
				if (response.combat) applyCombat(response.combat);
				return result;
			},
			SLOW_CHECK
		);
	}

	async function passCurrentCard(): Promise<void> {
		if (currentEncounter == null || player?.hp === 0) {
			return;
		}

		const encounter = currentEncounter;
		await runSubmission('문제를 넘기지 못했습니다.', async () => {
			const response = await postQuiz<SolvedResult & { combat: CombatUpdate }>('/api/quiz/pass', {
				...getBasePayload(encounter),
				isRetry: isRetrying
			});
			result = response;
			applyCombat(response.combat);
		});
	}

	async function judgeCurrentAnswer(answerText: string, regenerate: boolean): Promise<void> {
		if (currentEncounter == null || player?.hp === 0) {
			return;
		}

		const encounter = currentEncounter;

		await runSubmission(
			'AI 설명을 요청하지 못했습니다.',
			async () => {
				result = await postQuiz<WrongResult>('/api/quiz/judge', {
					...getBasePayload(encounter),
					answerText,
					regenerate
				});
			},
			SLOW_JUDGE
		);
	}

	async function reportCurrentEncounter(issues: QuizReportIssue[], details: string): Promise<void> {
		if (currentEncounter == null) return;

		const encounter = currentEncounter;
		await postQuiz<{ ok: true }>('/api/quiz/report', {
			...getBasePayload(encounter),
			issues,
			details
		});
		removeEncounterFromQueues(encounter.vocaId);
		moveToNextEncounter();
	}
</script>

<DungeonStatus {game} {combat} onUpdate={applyCombat} />

{#if exhausted}
	<section class="game-card complete exhaustion">
		<span class="rest-icon" aria-hidden="true">☾</span>
		<h2>잠시 쉬어 가세요</h2>
		<p>체력을 모두 사용했어요. 보물상자는 쉬는 동안에도 열 수 있어요.</p>
		<div class="game-inset recovery" role="status">
			<span>{recoverySeconds > 0 ? '다음 탐험까지' : '회복 완료'}</span>
			<strong
				>{Math.floor(recoverySeconds / 60)}:{String(recoverySeconds % 60).padStart(2, '0')}</strong
			>
		</div>
		{#if currentEncounter && finalAnswer}
			<div class="game-inset final-answer">
				<QuizHeader encounter={currentEncounter} />
				<span class="game-pill soft final-label">마지막 문제의 정답</span>
				<strong>{finalAnswer}</strong>
				{#if result?.pronunciationText}<small class="caption">[{result.pronunciationText}]</small
					>{/if}
				{#if result?.pronunciationIpa}<small class="caption"
						>영어 발음 {result.pronunciationIpa}</small
					>{/if}
				{#if answerParts}<p>{answerParts.before}<b>{finalAnswer}</b>{answerParts.after}</p>{/if}
			</div>
		{/if}
		<button class="button" type="button" onclick={() => goto(resolve('/'), { invalidateAll: true })}
			>{finalAnswer ? '정답 확인 완료 · 대시보드로' : '대시보드로 돌아가기'}</button
		>
	</section>
{:else if currentEncounter == null}
	<section class="game-card complete">
		<h2 class="complete-title">
			{#if loading}<span class="spinner" aria-hidden="true"></span>{/if}
			{loading ? '다음 단어를 불러오는 중…' : '잠시 숨을 고르세요'}
		</h2>
		<p>
			{errorMessage ||
				(loading ? '' : '지금 학습할 단어가 없어요. 1분마다 복습할 단어를 확인합니다.')}
		</p>
		<div class="complete-actions">
			<a class="button secondary" href={resolve('/')} data-sveltekit-preload-data="off">
				학습 기록 보기
			</a>
			<button type="button" class="button" disabled={loading} aria-busy={loading} onclick={loadMore}
				>다시 확인</button
			>
		</div>
	</section>
{:else}
	<section class="quiz-page">
		<QuizHeader encounter={currentEncounter} />

		{#key turnId}
			<QuizPrompt
				encounter={currentEncounter}
				{wrongResult}
				isSolved={solvedResult != null}
				solvedAnswer={solvedResult?.correctAnswer ?? ''}
				{isSubmitting}
				{errorMessage}
				{pendingMessage}
				onCheck={checkAnswer}
				onPass={passCurrentCard}
				onJudge={judgeCurrentAnswer}
				onReport={reportCurrentEncounter}
			/>
		{/key}

		{#if solvedResult != null}
			<QuizSolvedPanel {solvedResult} onNext={moveToNextEncounter} />
		{/if}
	</section>
{/if}

<style>
	.quiz-page {
		display: grid;
		gap: var(--spacing-3);
		margin-top: var(--spacing-3);
	}

	.complete {
		display: grid;
		gap: var(--spacing-4);
		margin-top: var(--spacing-4);
		padding: clamp(var(--spacing-4), 3vw, var(--spacing-6));
	}

	.complete-title {
		display: flex;
		align-items: center;
		gap: var(--spacing-2);
	}

	.complete-actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--spacing-3);
	}

	.exhaustion {
		justify-items: center;
		text-align: center;
	}

	.rest-icon {
		font-size: 2.5rem;
		color: var(--primary);
	}

	.recovery {
		display: grid;
		gap: var(--spacing-1);
		padding: var(--spacing-4) var(--spacing-8);
		color: var(--primary-strong);
		font-weight: var(--weight-bold);
	}

	.recovery strong {
		font-size: var(--text-3xl);
		font-weight: var(--weight-heavy);
		font-variant-numeric: tabular-nums;
	}

	.final-answer {
		display: grid;
		gap: var(--spacing-2);
		width: 100%;
		padding: var(--spacing-4);
		text-align: left;
	}

	.final-label {
		width: fit-content;
	}

	.final-answer > strong {
		font-size: var(--text-2xl);
		color: var(--primary);
	}
</style>
