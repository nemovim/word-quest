<script lang="ts">
	import Moon from '@lucide/svelte/icons/moon';
	import { onMount, onDestroy } from 'svelte';

	import DungeonStatus from './DungeonStatus.svelte';
	import QuizPrompt from './QuizPrompt.svelte';
	import QuizSolvedPanel from './QuizSolvedPanel.svelte';
	import RunResult from './RunResult.svelte';

	import type { BattleView, CombatUpdate, PlayerHealth } from '$lib/shared/types/combat.type';
	import type { QuizReportIssue } from '$lib/shared/types/quiz-report.type';
	import type { QuizEncounter, QuizPageData } from '$lib/shared/types/quiz.type';
	import type { QuizResult, SolvedResult, WrongResult } from '../quiz-result';

	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ChestStash from '$lib/components/ChestStash.svelte';
	import FilledSentence from '$lib/components/FilledSentence.svelte';
	import { RECOVERY_MS } from '$lib/shared/utils/game.util';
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
			resourceYield: { attack: number };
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
			if (!currentEncounter || result) await moveToNextEncounter();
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
	let lastAnswer = $state({ text: '', wrongAttempts: 0 });
	let pendingAttempt: { key: string; id: string } | undefined;
	let currentEncounter = $state<QuizEncounter | null>(null);
	let result = $state<QuizResult | null>(null);
	const finalAnswer = $derived(result?.correctAnswer ?? '');
	let isSubmitting = $state(false);
	let errorMessage = $state('');
	let needsRefresh = $state(false);
	// An exact or plain wrong check returns quickly; a slow one is an AI synonym verdict.
	const SLOW_CHECK = { message: '비슷한 뜻의 단어인지 AI에게 확인하는 중이에요…', afterMs: 600 };
	const SLOW_REVIEW = { message: 'AI가 확인하는 중이에요…', afterMs: 0 };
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
		wrongAttempts: number,
		recheck = false
	): Promise<QuizResult> {
		const key = JSON.stringify([turnId, answerText, recheck, wrongAttempts]);
		if (pendingAttempt?.key !== key) pendingAttempt = { key, id: crypto.randomUUID() };
		const actionId = recheck ? lastCheckActionId : pendingAttempt.id;
		if (currentEncounter == null || (exhausted && !recheck) || actionId == null) {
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
					...(recheck ? { recheck } : {}),
					isRetry: isRetrying
				});
				result = response;
				lastCheckActionId = actionId;
				lastAnswer = { text: answerText, wrongAttempts };
				pendingAttempt = undefined;
				if (response.status === 'wrong' && !response.isSynonym) isRetrying = true;
				if (response.combat) applyCombat(response.combat);
				updateLevel(response.level);
				return result;
			},
			recheck ? SLOW_REVIEW : SLOW_CHECK
		);
	}

	async function passCurrentCard(): Promise<void> {
		if (currentEncounter == null) {
			return;
		}

		const encounter = currentEncounter;
		await runSubmission('문제를 넘기지 못했습니다.', async () => {
			const response = await postQuiz<
				SolvedResult & { level: number; combat: CombatUpdate | null }
			>('/api/quiz/pass', {
				...getBasePayload(encounter),
				// After exhaustion only the study record is left to save.
				practice: practice || exhausted,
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
		>어휘 레벨 {formatLevel(level)}
		{#if levelDelta}
			<span class="delta" class:loss={levelDelta < 0}
				>{levelDelta > 0 ? '+' : '−'}{Math.abs(levelDelta).toFixed(2)}</span
			>
		{/if}
	</span>
{/snippet}

<div class="session" class:exhausted>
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
		<!-- Hidden, not removed, so the sound setting survives the rest. -->
		<div hidden={exhausted}>
			<DungeonStatus
				showReward={result !== null}
				{game}
				{combat}
				{levelLabel}
				onUpdate={applyCombat}
			/>
		</div>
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
				<header>
					<Moon size={36} aria-hidden="true" />
					<h2>{recoverySeconds ? '탐험을 마쳤어요' : '다시 출발할 수 있어요!'}</h2>
					<p class="caption">
						{recoverySeconds
							? '체력이 다했어요. 결과를 보며 잠깐 쉬어 가요.'
							: '체력을 모두 회복했어요.'}
					</p>
				</header>
				{#if player?.run}<RunResult run={player.run} />{/if}
				{#if currentEncounter && finalAnswer}
					<div class="game-inset final-answer">
						<small class="caption">마지막 문제의 정답</small>
						<div class="spread">
							<strong>{finalAnswer}</strong>
							{#if result?.pronunciationText}<small class="caption"
									>[{result.pronunciationText}]</small
								>{/if}
							{#if result?.pronunciationIpa}<small class="caption">{result.pronunciationIpa}</small
								>{/if}
						</div>
						<p>
							<FilledSentence template={currentEncounter.answerTemplate} fillText={finalAnswer} />
						</p>
					</div>
				{:else if currentEncounter && wrongResult}
					<div class="game-inset final-answer">
						<small class="caption">마지막 문제 · 내 답</small>
						<strong>{lastAnswer.text}</strong>
						{#if wrongResult.canRecheck}
							<p class="caption">AI가 맞는 답이라고 하면 체력을 돌려받고 탐험을 이어가요.</p>
						{/if}
						<div class="actions">
							<button
								type="button"
								class="button secondary"
								disabled={isSubmitting}
								onclick={() => void passCurrentCard().catch(() => {})}>정답 보기</button
							>
							{#if wrongResult.canRecheck}
								<button
									type="button"
									class="button"
									disabled={isSubmitting}
									onclick={() =>
										void checkAnswer(lastAnswer.text, false, lastAnswer.wrongAttempts, true).catch(
											() => {}
										)}>AI에게 물어보기</button
								>
							{/if}
						</div>
						{#if pendingMessage}
							<p class="caption" role="status">
								<span class="spinner" aria-hidden="true"></span>
								{pendingMessage}
							</p>
						{/if}
					</div>
				{/if}
				<ChestStash battle={combat?.battle ?? game.battle} wide onUpdate={applyCombat} />
				{#if recoverySeconds > 0}
					<div class="recovery" role="timer">
						<div class="spread">
							<span>다음 탐험까지</span><strong>{formatCountdown(recoverySeconds)}</strong>
						</div>
						<div class="game-bar">
							<span
								class="game-bar-fill"
								style:width={`${100 - (recoverySeconds * 100_000) / RECOVERY_MS}%`}
							></span>
						</div>
						<small class="caption"
							>틀린 단어는 곧 복습에 다시 나와요. 일반 학습은 보상이 없지만 레벨과 복습 기록은
							그대로 반영돼요.</small
						>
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
							>탐험 시작</button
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
				{#key turnId}
					<QuizPrompt
						encounter={currentEncounter}
						combat={!practice && !isRetrying}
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
		--corner: squircle;
		color: var(--success-strong);
		margin-inline-start: var(--spacing-1);
	}
	.delta.loss {
		color: var(--danger);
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

	.session.exhausted {
		display: block;
		max-width: 34rem;
		margin-inline: auto;
	}

	.exhaustion > header {
		display: grid;
		justify-items: center;
		gap: var(--spacing-1);
		color: var(--primary);
		text-align: center;
	}

	.exhaustion h2 {
		color: var(--text);
		font-size: var(--text-2xl);
	}

	.final-answer,
	.recovery {
		display: grid;
		gap: var(--spacing-1);
	}

	.final-answer {
		padding: var(--spacing-3);
	}

	.final-answer > .spread {
		justify-content: start;
	}

	.final-answer strong {
		font-size: var(--text-xl);
	}

	.recovery {
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
	}

	.exhaustion .actions > .button {
		flex: 1;
	}

	@media (max-width: 42rem) {
		.quiz-page {
			gap: var(--spacing-2);
			margin-top: var(--spacing-2);
		}
	}
</style>
