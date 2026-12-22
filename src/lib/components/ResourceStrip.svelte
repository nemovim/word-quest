<script lang="ts">
	import ResourceBadge from './ResourceBadge.svelte';

	import type { Snippet } from 'svelte';

	import { RESOURCE_YIELD_KINDS, type ResourceYieldKind } from '$lib/shared/utils/game.util';

	type Amounts = Partial<Record<ResourceYieldKind, number>>;
	let {
		wallet,
		gains,
		required,
		children
	}: { wallet: Amounts; gains?: Amounts; required?: Amounts; children?: Snippet } = $props();
</script>

<div class="strip" role="group" aria-label="보유 자원">
	{#each RESOURCE_YIELD_KINDS as kind (kind)}
		<ResourceBadge
			{kind}
			amount={wallet[kind] ?? 0}
			gain={gains?.[kind]}
			required={required?.[kind]}
		/>
	{/each}
	{@render children?.()}
</div>

<style>
	.strip {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--spacing-1);
	}
</style>
