<script lang="ts">
	import ChartColumn from '@lucide/svelte/icons/chart-column';
	import Hammer from '@lucide/svelte/icons/hammer';
	import House from '@lucide/svelte/icons/house';
	import Swords from '@lucide/svelte/icons/swords';
	import Wrench from '@lucide/svelte/icons/wrench';
	import { onMount } from 'svelte';

	import { beforeNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { navigating, page } from '$app/state';
	import { listenForPwaInstall } from '$lib/shared/utils/pwa-install.util';

	let { children } = $props();
	let showNavigationLoading = $state(false);
	const isSignIn = $derived(page.url.pathname === '/signin');

	const links = [
		{ href: '/', label: '홈', icon: House },
		{ href: '/quiz', label: '던전', icon: Swords },
		{ href: '/forge', label: '대장간', icon: Hammer },
		{ href: '/records', label: '기록', icon: ChartColumn }
	] as const;
	const isAdmin = $derived(page.data.isAdmin === true);

	onMount(listenForPwaInstall);
	let keyboardOpen = $state(false);
	onMount(() => {
		const viewport = window.visualViewport;
		if (!viewport) return;
		let restingHeight = window.innerHeight;
		function updateKeyboard() {
			if (!document.activeElement?.matches('input,textarea')) restingHeight = window.innerHeight;
			keyboardOpen =
				!!viewport &&
				(Math.max(restingHeight, window.innerHeight) - viewport.height > 120 ||
					viewport.height < 460) &&
				viewport.scale === 1 &&
				document.activeElement?.matches('input,textarea') === true;
		}
		// Removing a focused answer field fires focusout during Svelte's DOM update.
		function scheduleKeyboardUpdate() {
			queueMicrotask(updateKeyboard);
		}
		viewport.addEventListener('resize', updateKeyboard);
		document.addEventListener('focusin', scheduleKeyboardUpdate);
		document.addEventListener('focusout', scheduleKeyboardUpdate);
		return () => {
			viewport.removeEventListener('resize', updateKeyboard);
			document.removeEventListener('focusin', scheduleKeyboardUpdate);
			document.removeEventListener('focusout', scheduleKeyboardUpdate);
		};
	});

	beforeNavigate((navigation) => {
		if (!navigator.onLine && navigation.to != null && !navigation.willUnload) {
			navigation.cancel();
			window.location.assign(navigation.to.url);
		}
	});

	$effect(() => {
		if (navigating.to == null) {
			showNavigationLoading = false;
			return;
		}

		const timeout = setTimeout(() => {
			showNavigationLoading = true;
		}, 180);

		return () => clearTimeout(timeout);
	});
</script>

{#if showNavigationLoading}
	<div class="navigation-loading" role="status">
		<span>페이지를 불러오는 중…</span>
	</div>
{/if}

{#if !isSignIn}
	<header class:study={page.url.pathname === '/quiz'}>
		<a href={resolve('/')} aria-label="워드 퀘스트 홈" data-sveltekit-preload-data="off">
			<strong class="wordmark">wordquest<span aria-hidden="true">.</span></strong>
		</a>
		<nav class="segmented" class:keyboardOpen aria-label="주요 메뉴">
			{#each links as link (link.href)}
				<a
					href={resolve(link.href)}
					data-sveltekit-preload-data="off"
					aria-current={page.url.pathname === link.href ? 'page' : undefined}
				>
					<link.icon size={18} aria-hidden="true" />{link.label}
				</a>
			{/each}
			{#if isAdmin}
				<a
					href={resolve('/admin/reports')}
					data-sveltekit-preload-data="off"
					aria-current={page.url.pathname.startsWith('/admin') ? 'page' : undefined}
				>
					<Wrench size={18} aria-hidden="true" />관리
				</a>
			{/if}
		</nav>
	</header>
{/if}

<main class:study={page.url.pathname === '/quiz'} data-auth={isSignIn || undefined}>
	{@render children()}
</main>

<style>
	header,
	main {
		width: min(66rem, calc(100% - 2 * var(--spacing-4)));
		margin-inline: auto;
	}

	header {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--spacing-3);
		padding-block: var(--spacing-4);
	}

	nav {
		background: var(--surface);
		box-shadow: var(--surface-shadow);
	}

	main {
		margin-bottom: var(--spacing-8);
	}

	main.study {
		margin-bottom: 0;
	}

	main[data-auth='true'] {
		margin-bottom: 0;
	}

	.navigation-loading {
		position: fixed;
		z-index: 10;
		top: var(--spacing-3);
		left: 50%;
		overflow: hidden;
		border-radius: var(--radius-pill);
		padding: var(--spacing-2) var(--spacing-4);
		font-size: var(--text-sm);
		font-weight: var(--weight-bold);
		color: var(--primary);
		background: var(--surface);
		box-shadow: var(--surface-shadow);
		transform: translateX(-50%);
	}

	.navigation-loading::after {
		position: absolute;
		bottom: 0;
		left: 0;
		width: 45%;
		height: 0.2rem;
		background: var(--primary);
		content: '';
		animation: loading 0.9s ease-in-out infinite;
	}

	@keyframes loading {
		from {
			transform: translateX(-100%);
		}
		to {
			transform: translateX(225%);
		}
	}

	@media (min-width: 42.01rem) and (max-height: 500px) {
		header.study {
			padding-block: 0;
		}
	}
	@media (max-width: 42rem) {
		header.study {
			padding: 0;
		}
		header.study > a {
			display: none;
		}
		main.study:not([data-auth]) {
			padding-bottom: calc(4.5rem + env(safe-area-inset-bottom));
		}
		main:not([data-auth]) {
			padding-bottom: calc(7rem + env(safe-area-inset-bottom));
		}
		nav {
			position: fixed;
			bottom: 0;
			left: 0;
			right: 0;
			z-index: 8;
			border-radius: var(--radius-md) var(--radius-md) 0 0;
			--corner: squircle;
			padding-bottom: calc(var(--spacing-2) + env(safe-area-inset-bottom));
		}

		nav > a {
			flex-direction: column;
			gap: 0.1rem;
			min-height: 3.1rem;
			border-radius: var(--radius-sm);
			--corner: squircle;
			padding-inline: 0;
			font-size: var(--text-xs);
		}
	}

	@media (max-width: 42rem) {
		nav.keyboardOpen {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.navigation-loading::after {
			animation: none;
		}
	}
</style>
