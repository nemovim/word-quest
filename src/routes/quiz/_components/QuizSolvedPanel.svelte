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
		if (event.key !== 'Enter' || event.isComposing || event.repeat) {
			return;
		}

		event.preventDefault();
		onNext();
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<section class="game-card solved-panel" class:is-pass={solvedResult.status === 'pass'}>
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
	<button type="button" class="button" onclick={onNext}>다음 →</button>
</section>

<style>
	.solved-panel {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-4);
		padding: var(--spacing-4);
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
		font-size: var(--text-2xl);
		font-weight: var(--weight-heavy);
		color: var(--success-strong);
		overflow-wrap: anywhere;
	}

	.is-pass .solved-word {
		color: var(--text);
	}

	button {
		flex-shrink: 0;
		white-space: nowrap;
	}

	@media (max-width: 34rem) {
		.solved-panel {
			flex-direction: column;
			align-items: stretch;
		}

		button {
			width: 100%;
		}
	}
</style>
