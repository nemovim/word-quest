<script lang="ts">
	import type { SolvedResult } from '../quiz-result';

	let {
		solvedResult,
		onNext
	}: {
		solvedResult: SolvedResult;
		onNext: () => void;
	} = $props();

	function handleKeydown(event: KeyboardEvent): void {
		if (
			document.querySelector('dialog[open]') ||
			(event.target instanceof HTMLElement &&
				event.target.closest('a,button,select,input,textarea,summary'))
		)
			return;
		if (event.key !== 'Enter' || event.isComposing || event.repeat) {
			return;
		}

		event.preventDefault();
		onNext();
	}

	// "다음" appears where "확인하기" was, so a double click must not skip the result.
	const shownAt = performance.now();
	function handleClick(): void {
		if (performance.now() - shownAt > 350) onNext();
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<button type="button" class="button next" onclick={handleClick}>다음 문제</button>

<section
	aria-live="polite"
	class="game-card solved-panel"
	class:is-pass={solvedResult.status === 'pass'}
>
	<div class="solved-body">
		<div class="solved-meta">
			<span
				class="game-pill"
				class:success={solvedResult.status !== 'pass'}
				class:muted={solvedResult.status === 'pass'}
			>
				{solvedResult.status === 'pass' ? '넘김' : solvedResult.reasonLabel}
			</span>
			{#if solvedResult.acceptedAnswer}
				<span class="caption">내 답: <strong>{solvedResult.acceptedAnswer}</strong></span>
			{/if}
			<span class="game-pill muted">{solvedResult.nextReviewLabel} 뒤 복습</span>
		</div>
		<div class="solved-main">
			<strong class="solved-word">{solvedResult.correctAnswer}</strong>
			<small class="caption">[{solvedResult.pronunciationText}]</small>
			{#if solvedResult.pronunciationIpa}
				<small class="caption">{solvedResult.pronunciationIpa}</small>
			{/if}
		</div>
		{#if solvedResult.acceptedAnswer}
			<small class="caption">{solvedResult.hintText}</small>
		{/if}
	</div>
</section>

<style>
	.next {
		width: 100%;
		min-height: 3.25rem;
		font-size: var(--text-lg);
	}

	.solved-panel {
		padding: var(--spacing-3) var(--spacing-4);
	}

	.solved-panel:not(.is-pass) {
		border-color: color-mix(in oklch, var(--success) 45%, var(--line));
	}

	.solved-body {
		display: grid;
		gap: var(--spacing-2);
		min-width: 0;
	}

	.solved-meta,
	.solved-main {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--spacing-1) var(--spacing-2);
	}

	.solved-word {
		min-width: 0;
		font-size: var(--text-2xl);
		font-weight: var(--weight-heavy);
		color: var(--success-strong);
		overflow-wrap: anywhere;
	}

	.is-pass .solved-word {
		color: var(--text);
	}
</style>
