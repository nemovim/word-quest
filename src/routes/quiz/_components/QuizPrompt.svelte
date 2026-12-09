<script lang="ts">
	import type { QuizEncounter } from '$lib/shared/types/quiz.type';
	import type { QuizAnswerReview, QuizResult, WrongResult } from '../quiz-result';

	import { LANGUAGE_CODES } from '$lib/shared/types/general.type';
	import { QUIZ_REPORT_ISSUES, type QuizReportIssue } from '$lib/shared/types/quiz-report.type';
	import { splitQuizTemplate } from '$lib/shared/utils/answer.util';

	let {
		encounter,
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
			review?: QuizAnswerReview
		) => Promise<QuizResult>;
		onPass: () => Promise<void>;
	} = $props();

	let answerText = $state('');
	let wrongAttemptCount = $state(0);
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
	const hasNewAnswer = $derived(answerText.trim() !== '');
	const canReviewPrevious = $derived(
		wrongResult?.canRecheck === true && lastSubmittedAnswer !== ''
	);
	const promptParts = $derived({
		...splitQuizTemplate(encounter.promptTemplate),
		text: encounter.promptFillText
	});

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
		void answerInput?.focus();
	});

	$effect(() => {
		if (isSubmitting) return;
		void answerInput?.focus();
	});

	async function submitAnswer(review?: QuizAnswerReview): Promise<void> {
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
				review
			);
			if (result.status === 'wrong') {
				lastSubmittedAnswer = submittedAnswer;
				// A synonym that does not fit the sentence does not use up an attempt.
				if (!result.isSynonym) wrongAttemptCount += 1;
			}
		} catch {
			if (review === 'new' && answerText === '') answerText = submittedAnswer;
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
		if (hasNewAnswer) {
			await submitAnswer('new');
			return;
		}
		if (!canReviewPrevious) return;
		localErrorMessage = '';
		try {
			await onCheck(lastSubmittedAnswer, false, 'previous');
		} catch {
			// parent callback already set the visible error state
		}
	}

	async function handleSubmit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		await submitAnswer();
	}

	async function handleAnswerKeydown(event: KeyboardEvent): Promise<void> {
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

		void answerInput?.focus();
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

<section class="game-card prompt-panel" aria-label="예문 빈칸 퀴즈">
	<small class="game-pill soft sentence-label">해석</small>
	<p>
		{promptParts.before}<span class="highlight">{promptParts.text}</span>{promptParts.after}
	</p>
	<hr />
	<small class="game-pill soft sentence-label">예문</small>
	<p>
		{answerParts.before}{#if isSolved}<span class="solved-answer">{solvedAnswer}</span>{:else}<span
				class="blanks"
				><input
					bind:this={answerInput}
					bind:value={answerText}
					oninput={resizeAnswerInput}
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

	<div class="report-area">
		{#if reportSent}
			<small class="report-success">신고가 접수되었습니다.</small>
		{:else if !isReportOpen}
			<button type="button" class="report-button" onclick={() => (isReportOpen = true)}>
				문제 신고
			</button>
		{:else}
			<form class="game-inset report-form" aria-busy={isReporting} onsubmit={submitReport}>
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
				<div class="report-actions">
					<button
						type="button"
						class="button secondary"
						onclick={() => (isReportOpen = false)}
						disabled={isReporting}>취소</button
					>
					<button
						type="submit"
						class="button"
						disabled={isReporting || selectedIssues.length === 0}
					>
						{isReporting ? '저장 중…' : '신고 저장'}
					</button>
				</div>
				{#if reportError}
					<aside class="feedback-notice message-error" role="alert">{reportError}</aside>
				{/if}
			</form>
		{/if}
	</div>
</section>
{#if !isSolved}
	<section class="result-panel">
		<form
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
		{#if encounter.answerLang === LANGUAGE_CODES.EN && (hasNewAnswer || canReviewPrevious)}
			<button
				type="button"
				class="button secondary"
				onclick={requestAnswerReview}
				disabled={isSubmitting}
			>
				{hasNewAnswer ? 'AI로 답안 확인' : '답안 재검토'}
			</button>
		{/if}
		<div class="feedback-notes">
			{#if wrongResult}
				<aside class="game-card wrong-answer" class:synonym={wrongResult.isSynonym} role="status">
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
						{#if wrongAttemptCount >= 3}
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
				</aside>
			{/if}
			{#if pendingMessage}
				<aside class="game-card feedback-notice pending" role="status">
					<p><span class="spinner" aria-hidden="true"></span>{pendingMessage}</p>
				</aside>
			{/if}
			{#if localErrorMessage}
				<aside class="game-card feedback-notice answer-required" role="alert">
					<p>{localErrorMessage}</p>
				</aside>
			{:else if errorMessage}<aside class="game-card feedback-notice message-error" role="alert">
					{errorMessage}
				</aside>{/if}
		</div>
	</section>
{/if}

<style>
	.prompt-panel {
		display: grid;
		gap: var(--spacing-3);
		padding: clamp(var(--spacing-4), 3vw, var(--spacing-6));
	}

	.sentence-label {
		width: fit-content;
	}

	p {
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

	.highlight {
		padding: 0.1rem 0.45rem;
		border-radius: var(--radius-xs);
		background: var(--primary-soft);
		color: var(--primary-strong);
		font-weight: var(--weight-bold);
	}

	.blanks {
		position: relative;
		display: inline-grid;
		width: fit-content;
		margin: 0 var(--spacing-1);
	}

	.blanks input,
	.solved-answer {
		border: 0;
		border-bottom: 3px solid var(--primary);
		border-radius: var(--radius-xs) var(--radius-xs) 0 0;
		background: var(--primary-soft);
		font-weight: var(--weight-bold);
	}

	.blanks input {
		width: 8rem;
		min-width: 8rem;
		max-width: min(45vw, 14rem);
		padding: 0 var(--spacing-2);
		text-align: center;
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

	.solved-answer {
		padding: 0.05em 0.35em;
		color: var(--primary-strong);
		overflow-wrap: anywhere;
	}

	.report-area {
		display: grid;
		justify-items: end;
	}

	.report-button {
		border: 0;
		padding: 0;
		background: none;
		color: var(--text-soft);
		font-size: var(--text-xs);
		text-decoration: underline;
	}

	.report-form {
		display: grid;
		width: min(100%, 28rem);
		gap: var(--spacing-3);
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

	.report-actions {
		display: flex;
		justify-content: flex-end;
		gap: var(--spacing-2);
	}

	.report-success {
		color: var(--success);
		font-weight: var(--weight-bold);
	}

	.result-panel,
	.feedback-notes {
		display: grid;
		gap: var(--spacing-3);
	}

	.feedback-notes:empty {
		display: none;
	}

	.feedback-notes p {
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

	.feedback-notice,
	.wrong-answer {
		display: grid;
		gap: var(--spacing-2);
		min-width: 0;
		padding: var(--spacing-3) var(--spacing-4);
		overflow-wrap: anywhere;
	}

	.feedback-notice {
		font-weight: var(--weight-bold);
	}

	.wrong-answer:not(.synonym) {
		border-color: color-mix(in oklch, var(--danger) 45%, var(--line));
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

	.pending p {
		display: flex;
		align-items: center;
		gap: var(--spacing-2);
		color: var(--primary-strong);
	}
</style>
