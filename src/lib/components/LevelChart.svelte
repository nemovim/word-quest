<script lang="ts">
	import { formatLevel } from '$lib/shared/utils/level.util';

	const WEEK_MS = 7 * 86400000;
	const WIDTH = 600;
	const HEIGHT = 140;
	const INSET = 8;

	let {
		history,
		level,
		now
	}: { history: { level: number; at: number }[]; level: number; now: number } = $props();

	let activeIndex = $state<number | null>(null);

	const entries = $derived([
		...history.filter(({ at }) => at >= now - WEEK_MS),
		{ at: now, level }
	]);
	const low = $derived(Math.min(...entries.map((entry) => entry.level)) - 0.05);
	const high = $derived(Math.max(...entries.map((entry) => entry.level)) + 0.05);
	const points = $derived(
		entries.map((entry) => ({
			...entry,
			x: INSET + (WIDTH - 2 * INSET) * (1 - (now - entry.at) / WEEK_MS),
			y: INSET + ((HEIGHT - 2 * INSET) * (high - entry.level)) / (high - low)
		}))
	);
	const active = $derived(activeIndex == null ? null : points[activeIndex]);

	function formatTime(at: number): string {
		return new Intl.DateTimeFormat('ko-KR', {
			month: 'long',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit'
		}).format(at);
	}

	/** Selects the record nearest to the pointer, so the small dots need no exact aim. */
	function select(event: PointerEvent & { currentTarget: HTMLElement }): void {
		const { left, width } = event.currentTarget.getBoundingClientRect();
		const x = ((event.clientX - left) / width) * WIDTH;
		activeIndex = points.reduce(
			(nearest, point, i) =>
				Math.abs(point.x - x) < Math.abs(points[nearest].x - x) ? i : nearest,
			0
		);
	}
</script>

{#if points.length > 1}
	<!-- A tapped value stays until the next tap; with a mouse it goes when the pointer leaves. -->
	<div
		class="chart"
		role="img"
		aria-label={`최근 7일 어휘 레벨: ${formatLevel(points[0].level)}에서 ${formatLevel(level)}`}
		onpointerdown={select}
		onpointermove={select}
		onpointerleave={(event) => {
			if (event.pointerType === 'mouse') activeIndex = null;
		}}
	>
		<svg viewBox="0 0 {WIDTH} {HEIGHT}">
			{#each [INSET, HEIGHT / 2, HEIGHT - INSET] as y (y)}
				<path d="M0 {y}H{WIDTH}" stroke="currentColor" opacity=".12" />
			{/each}
			{#if active}
				<path d="M{active.x} 0V{HEIGHT}" stroke="currentColor" stroke-width="2" opacity=".35" />
			{/if}
			<polyline
				fill="none"
				stroke="currentColor"
				stroke-width="4"
				stroke-linejoin="round"
				points={points.map(({ x, y }) => `${x},${y}`).join(' ')}
			/>
			{#each points as { x, y }, i (i)}
				<circle
					cx={x}
					cy={y}
					r={i === (activeIndex ?? points.length - 1) ? 7 : 3}
					fill="currentColor"
				/>
			{/each}
		</svg>
		{#if active}
			<div
				class="tooltip"
				class:below={active.y < HEIGHT / 2}
				style:left="{(active.x / WIDTH) * 100}%"
				style:top="{(active.y / HEIGHT) * 100}%"
				style:--shift="{(-active.x / WIDTH) * 100}%"
			>
				<strong>{formatLevel(active.level)}</strong>
				{activeIndex === points.length - 1 ? '지금' : formatTime(active.at)}
			</div>
		{/if}
	</div>
	<div class="spread caption"><span>7일 전</span><span>오늘</span></div>
{:else}
	<p class="caption">학습 기록이 쌓이면 성장 그래프가 나타나요.</p>
{/if}

<style>
	.chart {
		position: relative;
		color: var(--primary);
		cursor: crosshair;
		touch-action: pan-y;
		user-select: none;
	}

	svg {
		display: block;
		width: 100%;
	}

	.tooltip {
		position: absolute;
		border-radius: var(--radius-sm);
		--corner: squircle;
		padding: var(--spacing-1) var(--spacing-2);
		background: var(--text);
		color: var(--surface);
		font-size: var(--text-xs);
		white-space: nowrap;
		pointer-events: none;
		transform: translate(var(--shift), calc(-100% - 0.75rem));
	}

	.tooltip.below {
		transform: translate(var(--shift), 0.75rem);
	}

	.tooltip strong {
		margin-right: var(--spacing-1);
		font-size: var(--text-sm);
	}
</style>
