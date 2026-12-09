<script lang="ts">
	import { onMount } from 'svelte';

	import { beforeNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { navigating, page } from '$app/state';
	import { listenForPwaInstall } from '$lib/shared/utils/pwa-install.util';

	let { children } = $props();
	let showNavigationLoading = $state(false);
	const isSignIn = $derived(page.url.pathname === '/signin');

	const links = [
		{ href: '/', label: '모험 기록' },
		{ href: '/quiz', label: '던전 학습' }
	] as const;
	const isAdmin = $derived(page.data.isAdmin === true);

	onMount(listenForPwaInstall);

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
	<header>
		<a href={resolve('/')} aria-label="워드 퀘스트 홈" data-sveltekit-preload-data="off">
			<strong class="wordmark">wordquest<span aria-hidden="true">.</span></strong>
		</a>
		<nav aria-label="주요 메뉴">
			{#each links as link (link.href)}
				<a
					href={resolve(link.href)}
					data-sveltekit-preload-data={link.href === '/' ? 'off' : undefined}
					aria-current={page.url.pathname === link.href ? 'page' : undefined}
				>
					{link.label}
				</a>
			{/each}
			{#if isAdmin}
				<a
					href={resolve('/admin/reports')}
					aria-current={page.url.pathname.startsWith('/admin/reports') ? 'page' : undefined}
				>
					신고 관리
				</a>
				<a
					href={resolve('/admin/examples')}
					aria-current={page.url.pathname.startsWith('/admin/examples') ? 'page' : undefined}
					>보류 예문</a
				>
			{/if}
		</nav>
	</header>
{/if}

<main
	class:study={page.url.pathname === '/quiz'}
	class={!isSignIn ? 'game-card workspace' : undefined}
	data-auth={isSignIn || undefined}
>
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
		gap: var(--spacing-4);
		padding-block: var(--spacing-5) var(--spacing-3);
	}

	header > a {
		border: var(--border);
		border-radius: var(--radius-md);
		padding: var(--spacing-2) var(--spacing-4);
		color: var(--brown);
		background: var(--paper);
		line-height: 1;
		box-shadow: var(--surface-shadow);
		transition:
			transform 0.15s,
			box-shadow 0.15s;
	}

	header > a:hover {
		transform: translateY(-1px);
		box-shadow: 0 4px 0 var(--paper-deep);
	}

	a {
		text-decoration: none;
	}

	nav {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem;
		padding: 0.25rem;
		border: var(--border);
		border-radius: var(--radius-lg);
		background: var(--paper-deep);
	}

	nav a {
		padding: 0.45rem 0.9rem;
		border-radius: calc(var(--radius-lg) - 0.25rem);
		font-size: var(--text-sm);
		font-weight: 700;
		color: var(--ink-soft);
		background: transparent;
		transition:
			background-color 0.15s,
			color 0.15s;
	}

	nav a:hover {
		color: var(--brown);
		background: color-mix(in oklch, var(--paper) 55%, transparent);
	}

	nav a[aria-current='page'] {
		color: var(--brown);
		background: var(--paper);
		box-shadow: 0 2px 0 var(--line);
	}

	main {
		margin-bottom: var(--spacing-8);
	}

	main.study {
		max-width: 52rem;
		padding: clamp(var(--spacing-3), 2vw, var(--spacing-6));
	}

	.workspace {
		padding: clamp(var(--spacing-3), 3.5vw, var(--spacing-8));
		background: var(--paper);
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
		border: var(--border);
		border-radius: var(--radius-pill);
		padding: var(--spacing-2) var(--spacing-4);
		font-size: var(--text-sm);
		font-weight: 700;
		color: var(--brown);
		background: var(--paper);
		box-shadow: var(--surface-shadow);
		transform: translateX(-50%);
	}

	.navigation-loading::after {
		position: absolute;
		bottom: 0;
		left: 0;
		width: 45%;
		height: 0.15rem;
		background: var(--brown);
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

	@media (max-width: 42rem) {
		header {
			gap: var(--spacing-2);
			padding-block: var(--spacing-3);
		}

		nav {
			flex: 1 1 auto;
		}

		nav a {
			flex: 1 0 auto;
			padding-inline: var(--spacing-3);
			text-align: center;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.navigation-loading::after {
			animation: none;
		}
	}
</style>
