<script lang="ts">
	import type { RunSummary } from '$lib/shared/types/combat.type';

	let { run }: { run: RunSummary } = $props();
	const stats = $derived([
		{ label: '맞힌 문제', value: run.correct, note: run.reviews ? `복습 ${run.reviews}` : '' },
		{ label: '처치', value: run.kills, note: run.bosses ? `보스 ${run.bosses}` : '' },
		{ label: '최고 연속 정답', value: run.bestCombo, note: run.isRecord ? '신기록!' : '' }
	]);
</script>

<div class="stats">
	{#each stats as { label, value, note } (label)}
		<div class="stat-tile">
			<small>{label}</small>
			<b>{value.toLocaleString()}</b>
			{#if note}<span class="game-pill reward">{note}</span>{/if}
		</div>
	{/each}
</div>

<style>
	.stat-tile {
		align-content: start;
		justify-items: center;
	}

	.stat-tile b {
		font-size: var(--text-3xl);
		line-height: 1.2;
	}
</style>
