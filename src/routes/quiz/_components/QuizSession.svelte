<script lang="ts">
	import Moon from '@lucide/svelte/icons/moon';
	import { onMount, onDestroy } from 'svelte';

	import DungeonStatus from './DungeonStatus.svelte';
	import QuizHeader from './QuizHeader.svelte';
	import QuizPrompt from './QuizPrompt.svelte';
	import QuizSolvedPanel from './QuizSolvedPanel.svelte';

	import type { BattleView, CombatUpdate, PlayerHealth } from '$lib/shared/types/combat.type';
	import type { QuizReportIssue } from '$lib/shared/types/quiz-report.type';
	import type { QuizEncounter, QuizPageData } from '$lib/shared/types/quiz.type';
	import type { QuizAnswerReview, QuizResult, SolvedResult, WrongResult } from '../quiz-result';

	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import FilledSentence from '$lib/components/FilledSentence.svelte';
	import { incomingDamage } from '$lib/shared/utils/game.util';
	import { formatCountdown } from '$lib/shared/utils/general.util';
	import { displayLevel, formatLevel } from '$lib/shared/utils/level.util';
	let {
		pageData,
		game
	}: {
		pageData: QuizPageData & { level: number };
		game: {
			revision: number;
			serverNow: number;
			player?: PlayerHealth;
			attack: number;
			armor: { defense: number };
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
	let practice = $state(false);
	const exhausted = $derived(player?.hp === 0 && !practice);
	let level = $derived(pageData.level);
	let levelDelta = $state(0);
	let deltaTimer: ReturnType<typeof setTimeout> | undefined;

	function updateLevel(next: number) {
		clearTimeout(deltaTimer);
		levelDelta = displayLevel(next) - displayLevel(level);
		level = next;
		if (levelDelta && alive) {
			deltaTimer = setTimeout(() => (levelDelta = 0), 2000);
		}
	}
	async function resumeBattle() {
		if (isSubmitting || loading) return;
		isSubmitting = true;
		try {
			applyCombat(await postQuiz<CombatUpdate>('/api/quiz/batch', { start: true }));
			practice = false;
			if (!currentEncounter || result?.status === 'pass' || finalAnswer)
				await moveToNextEncounter();
		} catch {
			errorMessage = '탐험을 다시 시작하지 못했어요. 잠시 후 다시 시도해 주세요.';
		} finally {
			isSubmitting = false;
		}
	}

	const recoverySeconds = $derived(Math.max(0, Math.ceil(((player?.recoverAt ?? 0) - now) / 1000)));
	let pollTimer: ReturnType<typeof setTimeout> | undefined;
	let alive = true;
	let turnId = $state('');
	let lastCheckActionId: string | undefined;
	let pendingAttempt: { key: string; id: string } | undefined;
	let currentEncounter = $state<QuizEncounter | null>(null);
	let result = $state<QuizResult | null>(null);
	const finalAnswer = $derived(result?.correctAnswer ?? '');
	let isSubmitting = $state(false);
	let errorMessage = $state('');
	let needsRefresh = $state(false);
	// An exact or plain wrong check returns quickly; a slow one is an AI synonym verdict.
	const SLOW_CHECK = { message: '비슷한 뜻의 단어인지 AI에게 확인하는 중이에요…', afterMs: 600 };
	const SLOW_REVIEW = { message: '이 답안이 문맥에 맞는지 확인하는 중이에요…', afterMs: 0 };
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
		clearTimeout(deltaTimer);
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
		if (loading || exhausted) return;
		loading = true;
		clearTimeout(pollTimer);
		try {
			if (!player) applyCombat(await postQuiz<CombatUpdate>('/api/quiz/batch', { start: true }));
			const next = await postQuiz<QuizPageData>('/api/quiz/batch', {
				sessionId: player?.id,
				practice,
				direction: pageData.directionMode
			});
			if (!alive) return;
			remainingQueue = next.encounters;
			currentEncounter = remainingQueue.shift() ?? null;
			turnId = crypto.randomUUID();
			lastCheckActionId = undefined;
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
		lastCheckActionId = undefined;
	}

	async function moveToNextEncounter(): Promise<void> {
		if (exhausted) return;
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
			practice,
			turnId,
			actionId: turnId,
			vocaId: encounter.vocaId,
			quizExampleId: encounter.quizExampleId,
			promptLang: encounter.promptLang,
			answerLang: encounter.answerLang
		};
	}

	async function postQuiz<T>(
		path: '/api/quiz/batch' | '/api/quiz/check' | '/api/quiz/pass' | '/api/quiz/report',
		payload: unknown
	): Promise<T> {
		const response = await fetch(path, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(payload)
		});

		if (!response.ok) {
			if (response.status === 409) {
				needsRefresh = true;
			}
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

	async function checkAnswer(
		answerText: string,
		passOnWrong: boolean,
		review?: QuizAnswerReview,
		wrongAttempts = 0
	): Promise<QuizResult> {
		const key = JSON.stringify([turnId, answerText, review, wrongAttempts]);
		if (pendingAttempt?.key !== key) pendingAttempt = { key, id: crypto.randomUUID() };
		const actionId = review === 'previous' ? lastCheckActionId : pendingAttempt.id;
		if (currentEncounter == null || exhausted || actionId == null) {
			throw new Error('풀고 있는 문제가 없습니다.');
		}

		const encounter = currentEncounter;

		return runSubmission(
			'정답을 확인하지 못했습니다.',
			async () => {
				const response = await postQuiz<
					QuizResult & { level: number; combat: CombatUpdate | null }
				>('/api/quiz/check', {
					...getBasePayload(encounter),
					answerText,
					wrongAttempts,
					passOnWrong,
					actionId,
					...(review == null ? {} : { recheck: true }),
					isRetry: isRetrying
				});
				result = response;
				lastCheckActionId = actionId;
				pendingAttempt = undefined;
				if (response.status === 'wrong' && !response.isSynonym) isRetrying = true;
				if (response.combat) applyCombat(response.combat);
				updateLevel(response.level);
				return result;
			},
			review == null ? SLOW_CHECK : SLOW_REVIEW
		);
	}

	async function passCurrentCard(): Promise<void> {
		if (currentEncounter == null || exhausted) {
			return;
		}

		const encounter = currentEncounter;
		await runSubmission('문제를 넘기지 못했습니다.', async () => {
			const response = await postQuiz<
				SolvedResult & { level: number; combat: CombatUpdate | null }
			>('/api/quiz/pass', {
				...getBasePayload(encounter),
				isRetry: isRetrying
			});
			result = response;
			if (response.combat) applyCombat(response.combat);
			updateLevel(response.level);
		});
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

{#snippet levelLabel()}
	<span aria-live="polite" aria-atomic="true"
		>내 Lv. {formatLevel(level)}
		{#if levelDelta}
			<span class="delta" class:loss={levelDelta < 0}
				>{levelDelta > 0 ? '+' : '−'}{Math.abs(levelDelta).toFixed(2)}</span
			>
		{/if}
	</span>
{/snippet}

<div class="session">
	{#if practice}
		<div class="game-card spread practice">
			<strong>{@render levelLabel()}</strong>
			<small class="caption">일반 학습 · 전투 보상 없음</small>
			{#if recoverySeconds > 0}<span class="game-pill"
					>탐험까지 {formatCountdown(recoverySeconds)}</span
				>
			{:else}<button class="button" disabled={isSubmitting || loading} onclick={resumeBattle}
					>탐험 재개</button
				>{/if}
		</div>
	{:else}
		<DungeonStatus
			showReward={result !== null}
			{game}
			{combat}
			{levelLabel}
			onUpdate={applyCombat}
		/>
	{/if}
	<div class="study-content">
		{#if needsRefresh}
			<div class="notice danger refresh">
				<span>학습 상태가 바뀌었어요.</span>
				<button class="button" onclick={() => window.location.reload()}>다시 불러오기</button>
			</div>
		{/if}

		{#if exhausted}
			<section class="game-card stack exhaustion">
				<Moon size={40} aria-hidden="true" />
				<h2>{recoverySeconds ? '탐험을 잠시 쉬어요' : '탐험 준비 완료'}</h2>
				<p>일반 학습에서도 레벨과 복습 기록이 반영돼요.</p>
				<div class="game-inset recovery" role="status">
					<span>{recoverySeconds > 0 ? '다음 탐험까지' : '회복 완료'}</span>
					{#if recoverySeconds > 0}<strong>{formatCountdown(recoverySeconds)}</strong>{/if}
				</div>
				{#if currentEncounter && finalAnswer}
					<div class="game-inset stack final-answer">
						<QuizHeader encounter={currentEncounter} />
						<span class="game-pill soft final-label">마지막 문제의 정답</span>
						<strong>{finalAnswer}</strong>
						{#if result?.pronunciationText}<small class="caption"
								>[{result.pronunciationText}]</small
							>{/if}
						{#if result?.pronunciationIpa}<small class="caption"
								>영어 발음 {result.pronunciationIpa}</small
							>{/if}
						<p>
							<FilledSentence template={currentEncounter.answerTemplate} fillText={finalAnswer} />
						</p>
					</div>
				{/if}
				{#if errorMessage}<p class="notice danger" role="alert">{errorMessage}</p>{/if}
				<div class="actions">
					<button
						class="button secondary"
						type="button"
						onclick={() => goto(resolve('/'), { invalidateAll: true })}>홈으로</button
					>
					{#if recoverySeconds > 0}<button
							class="button"
							disabled={isSubmitting}
							onclick={async () => {
								practice = true;
								if (!currentEncounter) remainingQueue = [...pageData.encounters];
								await moveToNextEncounter();
							}}>일반 학습 계속</button
						>
					{:else}<button class="button" disabled={isSubmitting} onclick={resumeBattle}
							>탐험 재개</button
						>{/if}
				</div>
			</section>
		{:else if currentEncounter == null}
			<section class="game-card stack">
				<h2 class="complete-title">
					{#if loading}<span class="spinner" aria-hidden="true"></span>{/if}
					{loading
						? '다음 단어를 불러오는 중…'
						: errorMessage
							? '문제를 불러오지 못했어요'
							: '지금은 복습할 단어가 없어요'}
				</h2>
				{#if errorMessage}
					<p class="notice danger" role="alert">{errorMessage}</p>
				{:else if !loading}
					<p class="caption">복습할 때가 된 단어를 1분마다 확인하고 있어요.</p>
				{/if}
				<div class="actions">
					<a class="button secondary" href={resolve('/add')}>단어 추가</a>
					<button
						type="button"
						class="button"
						disabled={loading}
						aria-busy={loading}
						onclick={loadMore}>다시 확인</button
					>
				</div>
			</section>
		{:else}
			<section class="quiz-page">
				<QuizHeader encounter={currentEncounter} />

				{#key turnId}
					<QuizPrompt
						passDamage={practice
							? 0
							: Math.min(
									player?.hp ?? 0,
									incomingDamage(
										currentEncounter.difficultyLevel,
										(combat?.battle ?? game.battle).boss,
										game.armor.defense
									)
								)}
						encounter={currentEncounter}
						{wrongResult}
						isSolved={solvedResult != null}
						solvedAnswer={solvedResult?.correctAnswer ?? ''}
						{isSubmitting}
						{errorMessage}
						{pendingMessage}
						onCheck={checkAnswer}
						onPass={passCurrentCard}
						onReport={reportCurrentEncounter}
					/>
				{/key}

				{#if solvedResult != null}
					<QuizSolvedPanel {solvedResult} onNext={moveToNextEncounter} />
				{/if}
			</section>
		{/if}
	</div>
</div>

<style>
	@media (max-height: 600px) {
		.study-content .quiz-page {
			gap: var(--spacing-2);
		}
		.quiz-page:has(:global(.wrong-answer)) > :global(header) {
			display: none;
		}
	}
	.study-content {
		min-width: 0;
	}
	@media (min-width: 52rem), (min-width: 42.01rem) and (max-height: 500px) {
		.session {
			display: grid;
			align-items: start;
			grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
			gap: var(--spacing-4);
		}
		.study-content .quiz-page,
		.study-content > section.game-card {
			margin-top: 0;
		}
	}
	.delta {
		background: var(--surface);
		padding: 0 var(--spacing-1);
		border-radius: var(--radius-sm);
		color: var(--success-strong);
		margin-inline-start: var(--spacing-1);
	}
	.delta.loss {
		color: var(--danger);
	}
	.practice {
		padding: var(--spacing-3) var(--spacing-4);
	}
	.practice strong {
		color: var(--primary);
	}
	.refresh {
		justify-content: space-between;
		margin-bottom: var(--spacing-3);
	}
	.quiz-page {
		display: grid;
		gap: var(--spacing-3);
		margin-top: var(--spacing-3);
	}

	.study-content > section.game-card {
		margin-top: var(--spacing-3);
	}

	.complete-title {
		display: flex;
		align-items: center;
		gap: var(--spacing-2);
	}

	.exhaustion {
		justify-items: center;
		color: var(--primary);
		text-align: center;
	}

	.exhaustion > :is(h2, p) {
		color: var(--text);
	}

	.recovery {
		display: grid;
		padding: var(--spacing-3) var(--spacing-8);
		font-size: var(--text-sm);
	}

	.recovery strong {
		font-size: var(--text-2xl);
		font-variant-numeric: tabular-nums;
	}

	.final-answer {
		--stack-gap: var(--spacing-2);
		width: 100%;
		padding: var(--spacing-4);
		color: var(--text);
		text-align: left;
	}

	.final-label {
		width: fit-content;
	}

	.final-answer > strong {
		font-size: var(--text-2xl);
	}

	@media (max-width: 42rem) {
		.quiz-page {
			gap: var(--spacing-2);
			margin-top: var(--spacing-2);
		}
	}
</style>
