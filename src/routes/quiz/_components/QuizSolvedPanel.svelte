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
				<span class="accepted-note">내 답: <strong>{solvedResult.acceptedAnswer}</strong></span>
			{/if}
			<span class="game-pill review">{solvedResult.nextReviewLabel} 뒤 복습</span>
		</div>
		<div class="solved-main">
			<strong class="solved-word">{solvedResult.correctAnswer}</strong>
			<small class="pronunciation">[{solvedResult.pronunciationText}]</small>
			{#if solvedResult.pronunciationIpa}
				<small class="ipa">{solvedResult.pronunciationIpa}</small>
			{/if}
		</div>
		{#if solvedResult.acceptedAnswer}
			<small class="nuance-hint">{solvedResult.hintText}</small>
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
		padding: 0.9rem 1rem;
	}
	.solved-panel:not(.is-pass) {
		background: color-mix(in oklch, var(--paper) 65%, var(--green));
	}
	.solved-body {
		display: grid;
		gap: 0.35rem;
		min-width: 0;
	}
	.solved-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem 0.6rem;
	}
	.accepted-note {
		font-size: var(--text-xs);
		color: var(--brown);
	}
	.solved-main {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.25rem 0.55rem;
	}
	.solved-word {
		font-size: var(--text-xl);
		color: var(--brown);
		overflow-wrap: anywhere;
	}
	.pronunciation,
	.ipa {
		color: var(--ink-soft);
		font-size: var(--text-sm);
	}
	.review {
		color: var(--ink-soft);
	}
	.nuance-hint {
		color: var(--ink-soft);
		font-size: var(--text-xs);
		line-height: 1.5;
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
