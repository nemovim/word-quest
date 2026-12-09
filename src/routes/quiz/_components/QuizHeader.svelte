<script lang="ts">
	import type { QuizEncounter } from '$lib/shared/types/quiz.type';

	let { encounter }: { encounter: QuizEncounter } = $props();
</script>

<header aria-label="학습 진행">
	<span class="game-pill soft"
		>{encounter.isNew ? '새 단어' : `복습 ${encounter.reviewStage}단계`}</span
	>
	<span class="game-pill">난이도 {encounter.difficultyLevel}</span>
	<span class="game-pill">활용도 {encounter.utilityScore}</span>
</header>

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		gap: var(--spacing-2);
		margin-block: var(--spacing-2);
	}
</style>
