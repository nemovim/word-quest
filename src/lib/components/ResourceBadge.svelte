<script lang="ts" module>
	import type { ResourceYieldKind } from '$lib/shared/utils/game.util';

	export type WalletKind = ResourceYieldKind | 'shards';
</script>

<script lang="ts">
	import ResourceIcon from './ResourceIcon.svelte';

	import { RESOURCE_YIELD_NAMES } from '$lib/shared/utils/game.util';
	let {
		kind,
		amount,
		mode = 'stock',
		gain,
		lacking = false
	}: {
		kind: WalletKind;
		amount: number;
		mode?: 'stock' | 'cost' | 'gain';
		gain?: number;
		lacking?: boolean;
	} = $props();
	const name = $derived(kind === 'shards' ? '기억의 파편' : RESOURCE_YIELD_NAMES[kind]);
</script>

<span
	class="game-pill resource"
	class:cost={mode === 'cost'}
	class:reward={kind === 'gold' && mode !== 'cost'}
	class:danger={lacking}
	title={name}
	aria-label={`${name} ${mode === 'gain' ? '획득' : mode === 'cost' ? '비용' : '보유'} ${amount}${lacking ? ', 부족' : ''}${gain ? `, 방금 ${gain} 획득` : ''}`}
>
	{#if kind === 'shards'}<span aria-hidden="true">✨</span>{:else}<ResourceIcon {kind} />{/if}
	<b>{mode === 'gain' ? '+' : ''}{amount.toLocaleString()}</b>{#if gain}<b class="gain"
			>+{gain.toLocaleString()}</b
		>{/if}
</span>

<style>
	.resource {
		min-width: 0;
		font-variant-numeric: tabular-nums;
		color: var(--text);
	}
	.resource.cost:not(.danger) {
		background: var(--surface);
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
