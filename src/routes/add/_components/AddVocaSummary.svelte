<script lang="ts">
	import type { AddVocaSummary } from '../add-view';

	import WordScores from '$lib/components/WordScores.svelte';

	let {
		voca,
		showScores = false
	}: {
		voca: AddVocaSummary;
		showScores?: boolean;
	} = $props();
</script>

<div class="summary">
	<p><strong>{voca.sourceText}</strong> → <strong class="target">{voca.targetText}</strong></p>
	<p class="caption">{voca.sourceDefinition}</p>
	{#if showScores}
		<div>
			<WordScores difficulty={voca.difficultyLevel} utility={voca.utilityScore} />
		</div>
	{/if}
</div>

<style>
	.summary {
		display: grid;
		gap: var(--spacing-1);
	}

	.target {
		color: var(--primary);
	}
</style>
