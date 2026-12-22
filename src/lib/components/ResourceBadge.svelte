<script lang="ts">
	import ResourceIcon from './ResourceIcon.svelte';

	import { RESOURCE_YIELD_NAMES, type ResourceYieldKind } from '$lib/shared/utils/game.util';
	let {
		kind,
		amount,
		mode = 'stock',
		required,
		gain,
		lacking = false
	}: {
		kind: ResourceYieldKind | 'shards';
		amount: number;
		mode?: 'stock' | 'cost' | 'gain';
		required?: number;
		gain?: number;
		lacking?: boolean;
	} = $props();
	const name = $derived(kind === 'shards' ? '기억의 파편' : RESOURCE_YIELD_NAMES[kind]);
	const short = $derived(lacking || (required !== undefined && amount < required));
</script>

<span
	class="game-pill resource"
	class:reward={kind === 'gold' && !short}
	class:danger={short}
	title={name}
	aria-label={`${name} ${mode === 'gain' ? '획득' : mode === 'cost' ? '비용' : '보유'} ${amount}${required === undefined ? '' : ' / 필요 ' + required}${gain ? `, 방금 ${gain} 획득` : ''}`}
>
	{#if kind === 'shards'}<span aria-hidden="true">✨</span>{:else}<ResourceIcon {kind} />{/if}
	<b
		>{mode === 'gain' ? '+' : ''}{amount.toLocaleString()}{#if required !== undefined}
			/ {required.toLocaleString()}{/if}</b
	>{#if gain}<b class="gain">+{gain.toLocaleString()}</b>{/if}
</span>

<style>
	.resource {
		min-width: 0;
		font-variant-numeric: tabular-nums;
		color: var(--text);
	}
	.resource.danger {
		color: var(--danger);
	}
	.gain {
		color: var(--success-strong);
	}
	.resource b {
		overflow-wrap: anywhere;
	}
	@media (max-width: 30rem) {
		.resource {
			padding-inline: 0.3rem;
			font-size: 0.76rem;
			gap: 0.15rem;
		}
	}
</style>
