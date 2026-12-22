<script lang="ts">
	import QuizHeader from './QuizHeader.svelte';

	import type { QuizEncounter } from '$lib/shared/types/quiz.type';
	import type { QuizResult, WrongResult } from '../quiz-result';

	import FilledSentence from '$lib/components/FilledSentence.svelte';
	import { QUIZ_REPORT_ISSUES, type QuizReportIssue } from '$lib/shared/types/quiz-report.type';
	import { splitQuizTemplate } from '$lib/shared/utils/answer.util';

	let {
		encounter,
		combat,
		onReport,
		wrongResult,
		isSolved,
		solvedAnswer,
		isSubmitting,
		errorMessage,
		pendingMessage,
		onCheck,
		onPass
	}: {
		encounter: QuizEncounter;
		combat: boolean;
		onReport: (issues: QuizReportIssue[], details: string) => Promise<void>;
		wrongResult: WrongResult | null;
		isSolved: boolean;
		solvedAnswer: string;
		isSubmitting: boolean;
		errorMessage: string;
		pendingMessage: string;
		onCheck: (
			answerText: string,
			passOnWrong: boolean,
			wrongAttempts: number,
			recheck?: boolean
		) => Promise<QuizResult>;
		onPass: () => Promise<void>;
	} = $props();

	let answerText = $state('');
	function showAnswer() {
		if (
			!window.matchMedia('(max-width:42rem)').matches ||
			document.activeElement !== answerInput ||
			!answerInput ||
			!actions
		)
			return;
		const viewport = window.visualViewport;
		const bottom = (viewport?.height ?? innerHeight) + (viewport?.offsetTop ?? 0);
		const inputTop = answerInput.getBoundingClientRect().top;
		const nav = document.querySelector('nav')?.getBoundingClientRect();
		const available = nav?.height ? Math.min(bottom, nav.top) : bottom;
		const overflow = actions.getBoundingClientRect().bottom + 16 - available;
		if (overflow > 0) window.scrollBy(0, Math.min(overflow, Math.max(0, inputTop - 32)));
	}
	$effect(() => {
		const viewport = window.visualViewport;
		if (!viewport) return;
		const adjust = () => requestAnimationFrame(showAnswer);
		viewport.addEventListener('resize', adjust);
		return () => viewport.removeEventListener('resize', adjust);
	});
	let actions = $state<HTMLFormElement>();
	let wrongAttemptCount = $state(0);
	let isReviewing = $state(false);
	const maxWrongAttempts = 5;
	let lastSubmittedAnswer = $state('');
	let localErrorMessage = $state('');
	let answerInput = $state<HTMLInputElement | null>(null);

	const reportIssueOptions: { value: QuizReportIssue; label: string }[] = [
		{ value: QUIZ_REPORT_ISSUES.WORD_MEANING, label: '단어·뜻' },
		{ value: QUIZ_REPORT_ISSUES.EXAMPLE, label: '예문' },
		{ value: QUIZ_REPORT_ISSUES.TRANSLATION, label: '해석' },
		{ value: QUIZ_REPORT_ISSUES.PRONUNCIATION, label: '발음' },
		{ value: QUIZ_REPORT_ISSUES.UTILITY_TOO_HIGH, label: '활용도가 너무 높음' },
		{ value: QUIZ_REPORT_ISSUES.UTILITY_TOO_LOW, label: '활용도가 너무 낮음' },
		{ value: QUIZ_REPORT_ISSUES.DIFFICULTY_TOO_HIGH, label: '난이도가 너무 높음' },
		{ value: QUIZ_REPORT_ISSUES.DIFFICULTY_TOO_LOW, label: '난이도가 너무 낮음' },
		{ value: QUIZ_REPORT_ISSUES.NOT_SUITABLE_FOR_QUIZ, label: '퀴즈에 부적합' },
		{ value: QUIZ_REPORT_ISSUES.OTHER, label: '기타' }
	];

	let isReportOpen = $state(false);
	let selectedIssues = $state<QuizReportIssue[]>([]);
	let reportDetails = $state('');
	let isReporting = $state(false);
	let reportSent = $state(false);
	let reportError = $state('');
	let lastExampleId = $state('');

	const answerParts = $derived(splitQuizTemplate(encounter.answerTemplate));
	const canReviewPrevious = $derived(
		wrongResult?.canRecheck === true && lastSubmittedAnswer !== ''
	);
	$effect(() => {
		if (lastExampleId === encounter.quizExampleId) return;
		lastExampleId = encounter.quizExampleId;
		wrongAttemptCount = 0;
		isReportOpen = false;
		selectedIssues = [];
		reportDetails = '';
		reportSent = false;
		reportError = '';
		answerText = '';
		lastSubmittedAnswer = '';
		localErrorMessage = '';
		answerInput?.style.removeProperty('width');
		if (!window.matchMedia('(pointer: coarse)').matches)
			answerInput?.focus({ preventScroll: true });
	});

	$effect(() => {
		if (isSubmitting) return;
		if (!window.matchMedia('(pointer: coarse)').matches)
			answerInput?.focus({ preventScroll: true });
	});

	async function submitAnswer(): Promise<void> {
		const submittedAnswer = answerText.trim();
		if (submittedAnswer === '') {
			localErrorMessage = '답을 먼저 입력해 주세요.';
			return;
		}

		localErrorMessage = '';
		answerText = '';
		answerInput?.style.removeProperty('width');

		try {
			const result = await onCheck(
				submittedAnswer,
				wrongAttemptCount + 1 >= maxWrongAttempts,
				wrongAttemptCount
			);
			if (result.status === 'wrong') {
				lastSubmittedAnswer = submittedAnswer;
				// A synonym that does not fit the sentence does not use up an attempt.
				if (!result.isSynonym) wrongAttemptCount += 1;
			}
		} catch {
			if (answerText === '') answerText = submittedAnswer;
			// parent callback already set the visible error state
		}
	}

	function resizeAnswerInput(event: Event): void {
		const input = event.currentTarget as HTMLInputElement;
		localErrorMessage = '';
		input.style.removeProperty('width');
		input.style.width = `${input.scrollWidth}px`;
	}

	async function passAnswer(): Promise<void> {
		if (answerText.trim() !== '' && !confirm('이 문제를 틀린 것으로 기록하고 넘길까요?')) return;
		localErrorMessage = '';
		try {
			await onPass();
		} catch {
			// parent callback already set the visible error state
		}
	}

	async function requestAnswerReview(): Promise<void> {
		localErrorMessage = '';
		isReviewing = true;
		try {
			await onCheck(lastSubmittedAnswer, false, Math.max(0, wrongAttemptCount - 1), true);
		} catch {
			// parent callback already set the visible error state
		} finally {
			isReviewing = false;
		}
	}

	async function handleSubmit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		await submitAnswer();
	}

	async function handleAnswerKeydown(event: KeyboardEvent): Promise<void> {
		if (
			event.isComposing ||
			(event.target instanceof HTMLElement && event.target.closest('select,summary,button,a'))
		)
			return;
		if (document.querySelector('dialog[open]')) return;
		if (!isSolved && event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !isSubmitting) {
			event.preventDefault();
			await passAnswer();
			return;
		}

		const target = event.target;
		const isEditableTarget =
			target instanceof HTMLElement &&
			(target.matches('input, textarea, select') || target.isContentEditable);
		if (
			isSolved ||
			isSubmitting ||
			isReportOpen ||
			isEditableTarget ||
			event.isComposing ||
			event.ctrlKey ||
			event.metaKey ||
			event.altKey ||
			event.key.length !== 1
		) {
			return;
		}

		if (!window.matchMedia('(pointer: coarse)').matches)
			answerInput?.focus({ preventScroll: true });
	}

	async function submitReport(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (selectedIssues.length === 0 || isReporting) return;

		isReporting = true;
		reportError = '';
		try {
			await onReport(selectedIssues, reportDetails.trim());
			reportSent = true;
			isReportOpen = false;
			selectedIssues = [];
			reportDetails = '';
		} catch {
			reportError = '신고를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.';
		} finally {
			isReporting = false;
		}
	}

	function handleReportKeydown(event: KeyboardEvent): void {
		event.stopPropagation();

		if (event.key !== 'Enter' || event.shiftKey || event.isComposing || isReporting) {
			return;
		}

		event.preventDefault();
		(event.currentTarget as HTMLTextAreaElement).form?.requestSubmit();
	}
</script>

<svelte:window onkeydown={handleAnswerKeydown} />

<QuizHeader {encounter} {combat}>
	{#if reportSent}
		<small class="caption">신고를 접수했어요.</small>
	{:else if !isReportOpen}
		<button type="button" class="text-button" onclick={() => (isReportOpen = true)}
			>문제 신고</button
		>
	{/if}
</QuizHeader>

<section class="game-card stack prompt-panel" aria-label="예문 빈칸 퀴즈">
	<p>
		<FilledSentence template={encounter.promptTemplate} fillText={encounter.promptFillText} />
	</p>
	<hr />
	<p>
		{answerParts.before}{#if isSolved}<span class="highlight solved-answer">{solvedAnswer}</span
			>{:else}<span class="blanks"
				><input
					bind:this={answerInput}
					bind:value={answerText}
					oninput={resizeAnswerInput}
					onfocus={() => requestAnimationFrame(showAnswer)}
					disabled={isSubmitting}
					autocomplete="off"
					enterkeyhint="done"
					form="quiz-answer-form"
					aria-label={wrongResult?.initialHint
						? `예문 빈칸 답안, 첫 글자 힌트 ${wrongResult.initialHint}`
						: '예문 빈칸 답안'}
					placeholder={wrongResult?.initialHint ?? ''}
				/>{#if encounter.answerWordCount > 1}<small class="game-pill word-count"
						>{encounter.answerWordCount}단어</small
					>{/if}</span
			>{/if}{answerParts.after}
	</p>

	{#if isReportOpen}
		<form class="game-inset stack report-form" aria-busy={isReporting} onsubmit={submitReport}>
			<fieldset>
				<legend>문제 유형 (복수 선택 가능)</legend>
				<div class="issue-options">
					{#each reportIssueOptions as option (option.value)}
						<label>
							<input
								type="checkbox"
								value={option.value}
								bind:group={selectedIssues}
								disabled={isReporting}
							/>
							<span>{option.label}</span>
						</label>
					{/each}
				</div>
			</fieldset>
			<label class="field">
				<span>상세 설명 (선택)</span>
				<textarea
					bind:value={reportDetails}
					maxlength="500"
					disabled={isReporting}
					onkeydown={handleReportKeydown}
					placeholder="설명이 필요하다면 간단히 알려 주세요."></textarea>
			</label>
			<div class="actions">
				<button
					type="button"
					class="button secondary"
					onclick={() => (isReportOpen = false)}
					disabled={isReporting}>취소</button
				>
				<button type="submit" class="button" disabled={isReporting || selectedIssues.length === 0}>
					{isReporting ? '저장 중…' : '신고 저장'}
				</button>
			</div>
			{#if reportError}
				<p class="notice danger" role="alert">{reportError}</p>
			{/if}
		</form>
	{/if}
</section>
{#if !isSolved}
	<section class="stack">
		<form
			bind:this={actions}
			id="quiz-answer-form"
			class="answer-actions"
			aria-busy={isSubmitting}
			onsubmit={handleSubmit}
		>
			<button type="button" class="button secondary" onclick={passAnswer} disabled={isSubmitting}
				>넘기기</button
			>
			<button class="button" type="submit" disabled={isSubmitting}>확인하기</button>
		</form>

		{#if wrongResult}
			<aside
				class="game-card stack wrong-answer"
				class:synonym={wrongResult.isSynonym}
				role="status"
			>
				<div class="wrong-header">
					<span
						class="game-pill"
						class:danger={!wrongResult.isSynonym}
						class:muted={wrongResult.isSynonym}
						>{wrongResult.isSynonym ? '비슷한 단어' : '오답'}</span
					>
					<span class="submitted-answer">
						<small class="caption">내 답</small>
						<strong class="submitted-value">{lastSubmittedAnswer}</strong>
					</span>
					{#if wrongAttemptCount > 0}
						<span class="game-pill attempts-left">
							남은 기회 {maxWrongAttempts - wrongAttemptCount}회
						</span>
					{/if}
				</div>
				{#if wrongResult.spellingDistance != null || wrongResult.hintText}
					<div class="wrong-hints">
						{#if wrongResult.spellingDistance != null}
							<p>
								정답과 <strong>{wrongResult.spellingDistance}글자</strong> 차이예요. 철자를 확인해 보세요.
							</p>
						{/if}
						{#if wrongResult.hintText}<p>{wrongResult.hintText}</p>{/if}
					</div>
				{/if}
				{#if canReviewPrevious}
					<button
						type="button"
						class="text-button review"
						onclick={requestAnswerReview}
						disabled={isSubmitting}
					>
						{#if isReviewing}<span class="spinner" aria-hidden="true"></span>{pendingMessage}
						{:else}이 답도 맞는지 AI에게 물어보기{/if}
					</button>
				{/if}
			</aside>
		{/if}
		{#if pendingMessage && !isReviewing}
			<p class="notice" role="status">
				<span class="spinner" aria-hidden="true"></span>{pendingMessage}
			</p>
		{/if}
		{#if localErrorMessage || errorMessage}
			<p class="notice danger" role="alert">{localErrorMessage || errorMessage}</p>
		{/if}
	</section>
{/if}

<style>
	.prompt-panel {
		--stack-gap: var(--spacing-3);
	}

	.prompt-panel > p {
		font-size: clamp(1.05rem, 2vw, 1.3rem);
		line-height: 1.6;
		overflow-wrap: anywhere;
	}

	hr {
		width: 100%;
		margin: var(--spacing-1) 0;
		border: 0;
		border-top: var(--border);
	}

	.blanks {
		position: relative;
		display: inline-grid;
		width: fit-content;
		margin: 0 var(--spacing-1);
	}

	/* One box for typing and for the answer, so the sentence does not shift when it is solved. */
	.blanks input,
	.solved-answer {
		box-sizing: border-box;
		min-width: 8rem;
		min-height: 2.4rem;
		padding: 0 var(--spacing-2);
		border: 0;
		border-bottom: 3px solid var(--primary);
		border-radius: var(--radius-xs) var(--radius-xs) 0 0;
		--corner: squircle;
		background: var(--primary-soft);
		font: inherit;
		font-weight: var(--weight-bold);
		text-align: center;
	}

	.solved-answer {
		display: inline-grid;
		align-content: center;
		margin: 0 var(--spacing-1);
	}

	.blanks input {
		width: 8rem;
		max-width: min(45vw, 14rem);
	}

	/* The blank is focused all the time, so a darker line marks it instead of a ring. */
	.blanks input:focus-visible {
		outline: 0;
		border-color: var(--primary-strong);
	}

	.blanks input::placeholder {
		color: var(--text-soft);
		opacity: 0.7;
	}

	.word-count {
		position: absolute;
		top: -0.7rem;
		right: 0.2rem;
		padding: 0.05rem 0.35rem;
		pointer-events: none;
	}

	.report-form {
		--stack-gap: var(--spacing-3);
		width: min(100%, 28rem);
		padding: var(--spacing-3);
		font-size: var(--text-sm);
	}

	.report-form fieldset {
		margin: 0;
		padding: 0;
		border: 0;
	}

	.report-form legend {
		margin-bottom: var(--spacing-2);
		font-weight: var(--weight-bold);
	}

	.report-form textarea {
		min-height: 4rem;
		resize: vertical;
	}

	.issue-options {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--spacing-2);
	}

	.issue-options label {
		display: flex;
		align-items: center;
		gap: var(--spacing-2);
	}

	section {
		--stack-gap: var(--spacing-3);
	}

	.wrong-answer p {
		font-size: var(--text-sm);
	}

	.answer-actions {
		display: grid;
		grid-template-columns: minmax(6rem, 1fr) 2fr;
		gap: var(--spacing-3);
	}

	.answer-actions .button {
		width: 100%;
		min-height: 3.25rem;
		font-size: var(--text-lg);
	}

	.wrong-answer {
		--stack-gap: var(--spacing-2);
		overflow-wrap: anywhere;
	}

	.wrong-answer:not(.synonym) {
		border-color: color-mix(in oklch, var(--danger) 45%, var(--line));
	}

	.review {
		display: flex;
		align-items: center;
		gap: var(--spacing-2);
		justify-self: start;
		margin-block: calc(-1 * var(--spacing-1));
	}

	.review:disabled {
		text-decoration: none;
	}

	.wrong-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--spacing-2) var(--spacing-3);
	}

	.submitted-answer {
		display: inline-flex;
		align-items: center;
		gap: var(--spacing-1);
		font-size: var(--text-sm);
	}

	.submitted-value {
		padding: 0.1rem 0.5rem;
		border-radius: var(--radius-xs);
		--corner: squircle;
		background: var(--surface);
	}

	.attempts-left {
		margin-left: auto;
	}

	.wrong-hints {
		display: grid;
		gap: var(--spacing-1);
		padding-top: var(--spacing-2);
		border-top: var(--border);
		color: var(--text-soft);
	}

	.wrong-hints strong {
		color: var(--text);
	}

	@media (max-width: 42rem), (max-height: 500px) {
		section {
			--stack-gap: var(--spacing-2);
		}
		.wrong-answer {
			--stack-gap: var(--spacing-1);
		}
		.prompt-panel {
			--stack-gap: var(--spacing-2);
		}
		.blanks input,
		.solved-answer {
			font-size: max(1rem, 16px);
			min-height: 2.5rem;
		}
		.blanks input {
			scroll-margin-block: 4rem 9rem;
		}
		.answer-actions {
			grid-template-columns: 1fr 1.15fr;
			gap: var(--spacing-2);
		}
		.answer-actions .button {
			padding-inline: var(--spacing-1);
			font-size: 1rem;
			min-height: max(3rem, 44px);
		}
		.answer-actions,
		.wrong-answer {
			scroll-margin-bottom: calc(5rem + env(safe-area-inset-bottom));
		}
		.submitted-answer {
			min-width: 0;
			max-width: 100%;
		}
		.submitted-answer small {
			flex-shrink: 0;
		}
		.submitted-value {
			min-width: 0;
			overflow-wrap: anywhere;
		}
	}
</style>
