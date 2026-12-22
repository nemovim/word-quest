<script lang="ts">
	import type { QuizEncounter } from '$lib/shared/types/quiz.type';
	import type { Snippet } from 'svelte';

	import WordScores from '$lib/components/WordScores.svelte';
	import { REVIEW_DAMAGE } from '$lib/shared/utils/game.util';

	let {
		encounter,
		combat = false,
		children
	}: { encounter: QuizEncounter; combat?: boolean; children?: Snippet } = $props();
</script>

<header aria-label="문제 정보">
	<span class="game-pill soft"
		>{encounter.isNew ? '새 단어' : `복습 ${encounter.reviewStage}단계`}</span
	>
	{#if combat && !encounter.isNew}<span class="game-pill accent">급소 · 피해 {REVIEW_DAMAGE}배</span
		>{/if}
	<WordScores difficulty={encounter.difficultyLevel} utility={encounter.utilityScore} />
	<div class="end">{@render children?.()}</div>
</header>

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--spacing-2);
		/* The text buttons are taller than the badges; take that slack out of the gaps. */
		margin-block: calc(-1 * var(--spacing-1));
	}

	.end {
		margin-left: auto;
	}
</style>
