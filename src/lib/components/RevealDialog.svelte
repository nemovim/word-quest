<script lang="ts">
	import type { Snippet } from 'svelte';

	/** Full-screen stage for a reward or forging result. It cannot be closed while `locked`. */
	let {
		open,
		locked,
		label,
		rare = false,
		onDismiss,
		children
	}: {
		open: boolean;
		locked: boolean;
		label: string;
		rare?: boolean;
		onDismiss: () => void;
		children: Snippet;
	} = $props();
	let dialog = $state<HTMLDialogElement>();

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		else if (!open && dialog.open) dialog.close();
	});
</script>

<dialog
	bind:this={dialog}
	class:rare
	aria-label={label}
	oncancel={(event) => {
		event.preventDefault();
		if (!locked) onDismiss();
	}}
	onclose={() => {
		// The browser may force a close; keep the owner's state in step.
		if (open) onDismiss();
	}}
>
	{#if open}<div class="stage">{@render children()}</div>{/if}
</dialog>

<style>
	:global(html:has(dialog[open])) {
		overflow: hidden;
	}

	dialog {
		position: fixed;
		inset: 0;
		width: 100%;
		max-width: none;
		height: 100dvh;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		overflow: auto;
		overscroll-behavior: contain;
		color: var(--text);
		background: radial-gradient(ellipse at 50% 40%, var(--surface), var(--gold-soft) 75%);
	}

	dialog.rare {
		background: radial-gradient(ellipse at 50% 40%, var(--gold-soft), var(--gold) 90%);
	}

	.stage {
		position: relative;
		display: grid;
		align-content: center;
		justify-items: center;
		gap: var(--spacing-6);
		min-height: 100%;
		padding: max(2rem, env(safe-area-inset-top)) var(--spacing-4)
			max(2rem, env(safe-area-inset-bottom));
		overflow: hidden;
		isolation: isolate;
	}

	@media (max-height: 640px), (max-width: 420px) {
		.stage {
			gap: var(--spacing-3);
			padding: max(1rem, env(safe-area-inset-top)) var(--spacing-3)
				max(1rem, env(safe-area-inset-bottom));
		}
	}

	@media (max-height: 420px) {
		.stage {
			gap: var(--spacing-2);
			padding-block: var(--spacing-2);
		}
	}
</style>
