<script lang="ts">
	import ChestArt from './ChestArt.svelte';

	import { resolve } from '$app/paths';
	let {
		count,
		bossCount = 0,
		href,
		onOpen,
		trigger = $bindable()
	}: {
		count: number;
		bossCount?: number;
		href?: '/quiz';
		onOpen?: () => void;
		trigger?: HTMLButtonElement;
	} = $props();
</script>

{#snippet contents()}
	<span class="chest-art" aria-hidden="true"><ChestArt stacked={count > 1} /></span>
	<b>{count}</b>
{/snippet}
{#if href}
	<a
		class={count > 0 ? 'button reward stash' : 'button secondary stash'}
		href={resolve(href)}
		aria-label={`보물상자 ${count}개 보러가기`}
		title={`보물상자 ${count}개${bossCount ? ` · 보스 ${bossCount}개` : ''}`}
		>{@render contents()}</a
	>
{:else}
	<button
		class={count > 0 ? 'button reward stash' : 'button secondary stash'}
		type="button"
		bind:this={trigger}
		onclick={onOpen}
		title={`보물상자 ${count}개${bossCount ? ` · 보스 ${bossCount}개` : ''}`}
		aria-label={`보물상자 열기 (${count}개)`}>{@render contents()}</button
	>
{/if}

<style>
	.stash {
		flex: none;
		min-width: 44px;
		padding: var(--spacing-1) var(--spacing-2);
		gap: var(--spacing-1);
	}

	.chest-art {
		width: 1.85rem;
	}

	b {
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
	}
</style>
