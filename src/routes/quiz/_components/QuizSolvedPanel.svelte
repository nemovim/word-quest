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

<section class="solved-panel">
	<div>
		{#if solvedResult.acceptedAnswer}<small class="accepted"
				>{solvedResult.reasonLabel} · 내 답: {solvedResult.acceptedAnswer}</small
			>{/if}
		<strong>{solvedResult.correctAnswer}</strong>
		<small>[{solvedResult.pronunciationText}]</small>
		{#if solvedResult.pronunciationIpa}<small>
				영어 발음 {solvedResult.pronunciationIpa}</small
			>{/if}
		<small class="review"
			>{solvedResult.status === 'pass' ? '넘김 · ' : ''}{solvedResult.nextReviewLabel} 뒤 복습</small
		>
		{#if solvedResult.acceptedAnswer}<small class="review">{solvedResult.hintText}</small>{/if}
	</div>
	<button type="button" class="button" onclick={onNext}>다음 →</button>
</section>

<style>
	.solved-panel {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.5rem 0.2rem;
	}
	button {
		white-space: nowrap;
	}
	small {
		color: var(--ink-soft);
		font-size: 0.8rem;
	}
	.review,
	.accepted {
		display: block;
		margin-top: 0.2rem;
	}
</style>
