<script lang="ts">
	import type { DashboardSummary } from '$lib/shared/types/dashboard.type';

	import { formatLevel } from '$lib/shared/utils/level.util';

	let { level, summary }: { level: number; summary: DashboardSummary } = $props();
	const stats = $derived([
		{ value: summary.todayStudiedCount, label: '오늘 학습' },
		{ value: summary.learningCount, label: '학습 중' },
		{ value: summary.memorizedCount, label: '기억한 단어' }
	]);
</script>

<header class="spread">
	<h2>어휘 레벨 <strong>{formatLevel(level)}</strong></h2>
	<span
		class="game-pill"
		class:success={summary.weeklyLevelDelta > 0}
		class:danger={summary.weeklyLevelDelta < 0}
	>
		최근 7일 {summary.weeklyLevelDelta > 0 ? '+' : ''}{summary.weeklyLevelDelta.toFixed(2)}
	</span>
</header>
<div class="stats">
	{#each stats as stat (stat.label)}
		<div class="stat-tile">
			<strong>{stat.value.toLocaleString()}</strong><small>{stat.label}</small>
		</div>
	{/each}
</div>

<style>
	h2 {
		display: grid;
		gap: var(--spacing-1);
		color: var(--text-soft);
		font-size: var(--text-sm);
	}

	h2 strong {
		color: var(--primary);
		font-size: 2.75rem;
		font-weight: var(--weight-heavy);
		font-variant-numeric: tabular-nums;
		line-height: 1;
	}

	.stat-tile strong {
		font-size: var(--text-2xl);
		font-weight: var(--weight-heavy);
	}
</style>
