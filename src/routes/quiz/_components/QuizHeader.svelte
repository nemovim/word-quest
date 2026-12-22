<script lang="ts">
	import type { QuizEncounter } from '$lib/shared/types/quiz.type';

	import WordScores from '$lib/components/WordScores.svelte';

	let { encounter }: { encounter: QuizEncounter } = $props();
</script>

<header aria-label="문제 정보">
	<span class="game-pill soft"
		>{encounter.isNew ? '새 단어' : `복습 ${encounter.reviewStage}단계`}</span
	>
	<WordScores difficulty={encounter.difficultyLevel} utility={encounter.utilityScore} />
</header>

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		gap: var(--spacing-2);
	}
</style>
