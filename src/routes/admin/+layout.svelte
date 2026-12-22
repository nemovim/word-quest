<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	let { children } = $props();
	const tabs = [
		{ href: '/admin/reports', label: '신고' },
		{ href: '/admin/examples', label: '보류 예문' }
	] as const;
</script>

<div class="page wide">
	<nav class="segmented" aria-label="관리 메뉴">
		{#each tabs as tab (tab.href)}
			<a
				href={resolve(tab.href)}
				data-sveltekit-preload-data="off"
				aria-current={page.url.pathname === tab.href ? 'page' : undefined}>{tab.label}</a
			>
		{/each}
	</nav>
	{@render children()}
</div>

<style>
	nav {
		width: min(100%, 20rem);
	}
</style>
