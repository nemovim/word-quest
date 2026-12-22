<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		description,
		children
	}: { title: string; description?: string; children?: Snippet } = $props();
</script>

<svelte:head><title>{title} · Word Quest</title></svelte:head>

<header class="spread">
	<div>
		<h1>{title}</h1>
		{#if description}<p>{description}</p>{/if}
	</div>
	{@render children?.()}
</header>

<style>
	header {
		padding-inline: var(--spacing-1);
	}

	h1 {
		font-size: var(--text-2xl);
	}

	p {
		margin-top: var(--spacing-1);
		color: var(--text-soft);
		font-size: var(--text-sm);
	}
</style>
