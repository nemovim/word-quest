<script lang="ts">
	import Heart from '@lucide/svelte/icons/heart';

	import type { Snippet } from 'svelte';

	import { clampNumber } from '$lib/shared/utils/general.util';

	let { hp, maxHp, children }: { hp: number; maxHp: number; children?: Snippet } = $props();
	const percent = $derived(maxHp > 0 ? clampNumber((hp / maxHp) * 100, 0, 100) : 0);
</script>

<div
	class="health"
	role="meter"
	aria-label="내 체력"
	aria-valuemin={0}
	aria-valuemax={maxHp}
	aria-valuenow={hp}
>
	<div class="spread">
		<span class="label">
			<Heart size={15} fill="currentColor" strokeWidth={1.5} aria-hidden="true" />내 체력
		</span>
		<span class="caption">{@render children?.()}<strong>{hp}</strong> / {maxHp}</span>
	</div>
	<div class="game-bar"><span class="game-bar-fill" style:width={`${percent}%`}></span></div>
</div>

<style>
	.health {
		--bar-color: var(--danger);
		display: grid;
		flex: 1;
		gap: var(--spacing-1);
		min-width: 0;
		font-variant-numeric: tabular-nums;
	}

	.label {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		color: var(--danger-strong);
		font-size: var(--text-xs);
		font-weight: var(--weight-bold);
	}

	strong {
		color: var(--text);
		font-size: var(--text-base);
	}
</style>
