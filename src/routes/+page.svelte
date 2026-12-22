<script lang="ts">
	import { signOut } from '@auth/sveltekit/client';
	import Moon from '@lucide/svelte/icons/moon';
	import Plus from '@lucide/svelte/icons/plus';
	import Swords from '@lucide/svelte/icons/swords';
	import { onMount, untrack } from 'svelte';

	import { version } from '../../package.json';

	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ChestStash from '$lib/components/ChestStash.svelte';
	import HealthBar from '$lib/components/HealthBar.svelte';
	import LevelOverview from '$lib/components/LevelOverview.svelte';
	import { formatCountdown } from '$lib/shared/utils/general.util';
	import { pwaInstallPrompt, requestPwaInstall } from '$lib/shared/utils/pwa-install.util';

	let { data } = $props();
	let battle = $derived(data.game.battle);
	const maxHp = $derived(data.game.armor.maxHp);
	const currentHp = $derived(data.game.player?.hp ?? maxHp);
	let showIosInstallOption = $state(false);
	let showIosInstallHelp = $state(false);
	let now = $state(untrack(() => data.game.serverNow));
	const recoverySeconds = $derived(
		data.game.player?.hp === 0
			? Math.max(0, Math.ceil(((data.game.player.recoverAt ?? 0) - now) / 1000))
			: 0
	);

	const REFRESH_INTERVAL_MS = 30_000;

	onMount(() => {
		let refreshedAt = Date.now();
		const recoveryTimer = setInterval(() => (now = Date.now()), 1000);
		const navigatorWithStandalone = navigator as Navigator & { standalone?: boolean };
		const isIos =
			/iPad|iPhone|iPod/.test(navigator.userAgent) ||
			(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
		const isStandalone =
			navigatorWithStandalone.standalone === true ||
			window.matchMedia('(display-mode: standalone)').matches;
		const refreshWhenVisible = () => {
			if (document.visibilityState !== 'visible') return;
			if (Date.now() - refreshedAt < REFRESH_INTERVAL_MS) return;
			refreshedAt = Date.now();
			void invalidateAll();
		};

		showIosInstallOption = isIos && !isStandalone;
		document.addEventListener('visibilitychange', refreshWhenVisible);

		return () => {
			clearInterval(recoveryTimer);
			document.removeEventListener('visibilitychange', refreshWhenVisible);
		};
	});
</script>

<svelte:head><title>Word Quest</title></svelte:head>

<div class="page">
	<section class="game-card stack" aria-label="학습 현황">
		<LevelOverview level={data.user.currentLevel} summary={data.summary} />
		<div class="game-inset adventure">
			<HealthBar hp={currentHp} {maxHp} />
			<ChestStash
				{battle}
				onUpdate={(result) => {
					battle = result.battle;
				}}
			/>
		</div>
		{#if recoverySeconds > 0}
			<p class="notice">
				<Moon size={18} aria-hidden="true" />
				전투 회복까지 {formatCountdown(recoverySeconds)} · 그동안 보상 없이 학습할 수 있어요.
			</p>
		{/if}
		<a class="button explore" href={resolve('/quiz')}>
			<Swords size={20} aria-hidden="true" />
			{recoverySeconds > 0 ? '일반 학습' : '던전 학습'}
		</a>
		<a class="button secondary add" href={resolve('/add')}>
			<Plus size={18} aria-hidden="true" />
			단어 추가
		</a>
		<p class="caption total">
			지금까지 {data.summary.totalReviewCount.toLocaleString()}번 학습했어요
		</p>
	</section>

	<footer class="actions caption">
		<span class="start">{data.user.email}</span>
		{#if $pwaInstallPrompt || showIosInstallOption}
			<button
				class="text-button"
				onclick={() =>
					$pwaInstallPrompt ? requestPwaInstall() : (showIosInstallHelp = !showIosInstallHelp)}
				aria-expanded={$pwaInstallPrompt ? undefined : showIosInstallHelp}
				aria-controls={$pwaInstallPrompt ? undefined : 'ios-install-help'}>앱 설치</button
			>
		{/if}
		<button class="text-button" onclick={() => signOut()}>로그아웃</button>
		<span>v{version}</span>
	</footer>

	{#if showIosInstallHelp}
		<aside id="ios-install-help" class="game-card stack" aria-labelledby="install-help-title">
			<h2 id="install-help-title">아이폰에 설치하기</h2>
			<ol>
				<li>Safari에서 이 페이지를 열어 주세요.</li>
				<li><strong>공유</strong> 버튼 또는 <strong>더 보기 → 공유</strong>를 누르세요.</li>
				<li><strong>홈 화면에 추가</strong>를 선택하세요.</li>
				<li><strong>웹 앱으로 열기</strong>를 켜고 <strong>추가</strong>를 누르세요.</li>
			</ol>
			<button class="button secondary" onclick={() => (showIosInstallHelp = false)}>닫기</button>
		</aside>
	{/if}
</div>

<style>
	.adventure {
		display: flex;
		align-items: center;
		gap: var(--spacing-3);
		padding: var(--spacing-3);
	}

	.button.explore,
	.button.add {
		width: 100%;
	}

	.explore {
		min-height: 3.5rem;
		font-size: var(--text-lg);
	}

	.total {
		text-align: center;
	}

	footer {
		padding-inline: var(--spacing-1);
	}

	.start {
		overflow-wrap: anywhere;
	}

	ol {
		display: grid;
		gap: var(--spacing-2);
		margin: 0;
		padding-left: var(--spacing-5);
	}

	aside .button {
		justify-self: end;
	}
</style>
