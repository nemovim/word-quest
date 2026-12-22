<script lang="ts">
	import Heart from '@lucide/svelte/icons/heart';

	import type { Snippet } from 'svelte';

	import { clampNumber } from '$lib/shared/utils/general.util';

	let { hp, maxHp, children }: { hp: number; maxHp: number; children?: Snippet } = $props();
	const percent = $derived(maxHp > 0 ? clampNumber((hp / maxHp) * 100, 0, 100) : 0);
</script>

<!-- One slim line, so it never looks like the monster's thick bar. -->
<div
	class="health"
	role="meter"
	aria-label="내 체력"
	aria-valuemin={0}
	aria-valuemax={maxHp}
	aria-valuenow={hp}
>
	<Heart size={18} fill="currentColor" strokeWidth={1.5} aria-hidden="true" />
	<div class="game-bar"><span class="game-bar-fill" style:width={`${percent}%`}></span></div>
	<span class="caption">{@render children?.()}<strong>{hp}</strong> / {maxHp}</span>
</div>

<style>
	.health {
		--bar-color: var(--danger);
		--bar-height: 0.45rem;
		display: flex;
		flex: 1;
		align-items: center;
		gap: var(--spacing-2);
		min-width: 0;
		color: var(--danger);
		font-variant-numeric: tabular-nums;
	}

	.game-bar {
		flex: 1;
	}

	.caption {
		white-space: nowrap;
	}

	strong {
		color: var(--text);
		font-size: var(--text-base);
	}
</style>
