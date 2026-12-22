<script lang="ts">
	import ResourceBadge from './ResourceBadge.svelte';

	import type { WalletKind } from './ResourceBadge.svelte';
	import type { SubmitFunction } from '@sveltejs/kit';
	import type { Component } from 'svelte';

	import { enhance } from '$app/forms';

	/** The one way the forge spends resources: what you have, what you gain, and a priced button. */
	let {
		icon: Icon,
		name,
		value,
		gain,
		action,
		fields,
		cost,
		wallet,
		disabled,
		submit
	}: {
		icon: Component<{ size?: number }>;
		name: string;
		value: string;
		/** What one purchase adds; empty when nothing is left to buy. */
		gain?: string;
		action: string;
		fields: Record<string, string | number>;
		cost: Partial<Record<WalletKind, number>>;
		wallet: Partial<Record<WalletKind, number>>;
		disabled: boolean;
		submit: SubmitFunction;
	} = $props();
	const id = $props.id();
	const prices = $derived(
		(Object.entries(cost) as [WalletKind, number][]).filter(([, amount]) => amount > 0)
	);
	const lacking = $derived(prices.some(([kind, amount]) => (wallet[kind] ?? 0) < amount));
</script>

<form class="game-inset" class:wide={prices.length > 1} method="POST" use:enhance={submit}>
	{#each Object.entries(fields) as [key, field] (key)}
		<input type="hidden" name={key} value={field} />
	{/each}
	<div class="info">
		<span class="name" id="{id}-name"><Icon size={16} />{name}</span>
		<span class="value"
			><strong>{value}</strong>{#if gain}<small>{gain}</small>{/if}</span
		>
	</div>
	<button
		class="button"
		id="{id}-action"
		aria-labelledby="{id}-name {id}-action"
		disabled={disabled || lacking}
	>
		{action}
		{#each prices as [kind, amount] (kind)}
			<ResourceBadge {kind} {amount} mode="cost" lacking={(wallet[kind] ?? 0) < amount} />
		{/each}
	</button>
</form>

<style>
	form {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--spacing-3);
		padding: var(--spacing-3);
	}

	.wide {
		grid-template-columns: minmax(0, 1fr);
	}

	.info {
		display: grid;
		gap: var(--spacing-1);
	}

	.name,
	.value {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--spacing-2);
	}

	.name {
		gap: 0.3rem;
		color: var(--text-soft);
		font-size: var(--text-sm);
		font-weight: var(--weight-bold);
	}

	.value {
		align-items: baseline;
		font-variant-numeric: tabular-nums;
	}

	strong {
		font-size: var(--text-xl);
		line-height: 1.2;
	}

	small {
		color: var(--success-strong);
		font-weight: var(--weight-bold);
	}

	.button {
		flex-wrap: wrap;
		min-width: 7rem;
		min-height: 40px;
		padding: var(--spacing-1) var(--spacing-2);
	}

	/* Prices must stay readable while the button is unavailable. */
	.button:disabled {
		--button-bg: var(--surface-deep);
		--button-edge: var(--line);
		--button-ink: var(--text-soft);
		opacity: 1;
	}

	.wide .button {
		width: 100%;
	}
</style>
