<script lang="ts">
	import LevelOverview from '$lib/components/LevelOverview.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import { formatLevel } from '$lib/shared/utils/level.util';

	let { data } = $props();
	const week = 7 * 86400000;
	const points = $derived([
		...data.history
			.map((h) => ({ at: Date.parse(h.recordedAt), level: h.level }))
			.filter((h) => h.at >= data.now - week),
		{ at: data.now, level: data.level }
	]);
	const low = $derived(Math.min(...points.map((p) => p.level)) - 0.05);
	const high = $derived(Math.max(...points.map((p) => p.level)) + 0.05);
	const curve = $derived(
		points.map((p) => [
			8 + 584 * (1 - (data.now - p.at) / week),
			8 + (124 * (high - p.level)) / (high - low)
		])
	);
</script>

<div class="page">
	<PageHeader title="기록" />
	<section class="game-card stack" aria-label="어휘 레벨 변화">
		<LevelOverview level={data.level} summary={data.summary} />
		{#if points.length > 1}
			<svg viewBox="0 0 600 140" role="img" aria-label="최근 어휘 레벨 변화">
				{#each [10, 70, 130] as y (y)}<path
						d={'M8 ' + y + 'H592'}
						stroke="currentColor"
						opacity=".12"
					/>{/each}
				<polyline
					fill="none"
					stroke="currentColor"
					stroke-width="4"
					stroke-linejoin="round"
					points={curve.map((pair) => pair.join(',')).join(' ')}
				/>
				{#each curve as [x, y], i (i)}<circle
						cx={x}
						cy={y}
						r={i === curve.length - 1 ? 6 : 3}
						fill="currentColor"><title>{formatLevel(points[i].level)}</title></circle
					>{/each}</svg
			>
			<div class="spread caption"><span>7일 전</span><span>오늘</span></div>
		{:else}<p class="caption">학습 기록이 쌓이면 성장 그래프가 나타나요.</p>{/if}
	</section>
	<section class="game-card stack" aria-labelledby="ranking-title">
		<header class="spread">
			<h2 id="ranking-title">어휘 레벨 순위</h2>
			<span class="game-pill">상위 10명 · 내 주변</span>
		</header>
		<p class="caption">서로 다른 단어 10개부터 참여해요. 순위 반영에 약 1분 걸릴 수 있어요.</p>
		<ol class="ranking-list">
			{#each data.ranking as entry, index (index)}
				<li class:current-user={entry.isCurrentUser}>
					<span class="rank" data-rank={entry.rank <= 3 ? entry.rank : undefined}>{entry.rank}</span
					>
					<span class="ranking-name"
						>{entry.name}{#if entry.isCurrentUser}
							<span class="game-pill accent">나</span>{/if}</span
					>
					<span class="caption">{entry.studiedCount.toLocaleString()}개 학습</span>
					<strong>{formatLevel(entry.level)}</strong>
				</li>
			{:else}<li class="caption">아직 순위에 오른 모험가가 없어요.</li>{/each}
		</ol>
	</section>
</div>

<style>
	svg {
		width: 100%;
		color: var(--primary);
	}
	.ranking-list {
		display: grid;
		gap: var(--spacing-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.ranking-list li {
		display: grid;
		grid-template-columns: 2rem minmax(0, 1fr) auto auto;
		align-items: center;
		gap: var(--spacing-2);
		padding: var(--spacing-2);
		border-radius: var(--radius-md);
		font-size: var(--text-sm);
	}

	.ranking-list .current-user {
		background: var(--primary-soft);
	}

	.rank {
		display: grid;
		place-items: center;
		width: 1.8rem;
		height: 1.8rem;
		border-radius: 50%;
		background: var(--surface-soft);
		color: var(--text-soft);
		font-size: var(--text-xs);
		font-weight: var(--weight-bold);
		font-variant-numeric: tabular-nums;
	}

	.rank[data-rank] {
		background: var(--gold-soft);
		color: var(--gold-strong);
	}

	.rank[data-rank='1'] {
		background: var(--gold);
		color: var(--text);
	}

	.ranking-name {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--spacing-1);
		font-weight: var(--weight-bold);
		overflow-wrap: anywhere;
	}

	.ranking-list strong {
		color: var(--primary);
		font-variant-numeric: tabular-nums;
	}

	.ranking-list li:only-child {
		display: flex;
	}
	@media (max-width: 30rem) {
		.ranking-list li {
			grid-template-columns: 2rem 1fr auto;
		}
		.ranking-list li > .caption {
			display: none;
		}
	}
</style>
