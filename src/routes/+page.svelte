<script lang="ts">
	import { signOut } from '@auth/sveltekit/client';
	import Download from '@lucide/svelte/icons/download';
	import Heart from '@lucide/svelte/icons/heart';
	import Swords from '@lucide/svelte/icons/swords';
	import { onMount, untrack } from 'svelte';

	import { version } from '../../package.json';

	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ChestStash from '$lib/components/ChestStash.svelte';
	import Forge from '$lib/components/Forge.svelte';
	import { pwaInstallPrompt, requestPwaInstall } from '$lib/shared/utils/pwa-install.util';

	let { data, form } = $props();
	let savedMaxHp = $state<{ value: number; revision: number }>();
	const maxHp = $derived(
		savedMaxHp && savedMaxHp.revision > data.game.revision
			? savedMaxHp.value
			: data.game.armor.maxHp
	);
	const currentHp = $derived(data.game.player?.hp ?? maxHp);
	const hpPercent = $derived(maxHp > 0 ? Math.max(0, Math.min(100, (currentHp / maxHp) * 100)) : 0);
	let showIosInstallOption = $state(false);
	let showIosInstallHelp = $state(false);
	let now = $state(untrack(() => data.game.serverNow));
	const recoverySeconds = $derived(
		data.game.player?.hp === 0
			? Math.max(0, Math.ceil(((data.game.player.recoverAt ?? 0) - now) / 1000))
			: 0
	);

	const summary = $derived(data.summary);
	const weeklyDelta = $derived(
		`${summary.weeklyLevelDelta > 0 ? '+' : ''}${summary.weeklyLevelDelta.toFixed(2)}`
	);
	const notes = $derived([
		{ value: summary.todayStudiedCount, label: '오늘 학습' },
		{ value: summary.learningCount, label: '학습 중' },
		{ value: summary.memorizedCount, label: '기억한 단어' }
	]);

	onMount(() => {
		const recoveryTimer = setInterval(() => (now = Date.now()), 1000);
		const navigatorWithStandalone = navigator as Navigator & { standalone?: boolean };
		const isIos =
			/iPad|iPhone|iPod/.test(navigator.userAgent) ||
			(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
		const isStandalone =
			navigatorWithStandalone.standalone === true ||
			window.matchMedia('(display-mode: standalone)').matches;
		const refreshWhenVisible = () => {
			if (document.visibilityState === 'visible') void invalidateAll();
		};

		showIosInstallOption = isIos && !isStandalone;
		document.addEventListener('visibilitychange', refreshWhenVisible);

		return () => {
			clearInterval(recoveryTimer);
			document.removeEventListener('visibilitychange', refreshWhenVisible);
		};
	});
</script>

<div class="dashboard">
	<div class="record">
		<section class="game-card overview" aria-label="학습 현황">
			<header>
				<h1>
					어휘 레벨
					<strong>{(Math.floor(data.user.currentLevel * 100) / 100).toFixed(2)}</strong>
				</h1>
				<span class="game-pill" class:success={summary.weeklyLevelDelta > 0}>
					최근 7일 {weeklyDelta}
				</span>
			</header>
			<div class="counts">
				{#each notes as note (note.label)}<div class="stat-tile">
						<strong>{note.value}</strong><small>{note.label}</small>
					</div>{/each}
			</div>
			<div class="adventure-status" aria-label="탐험 현황">
				<div
					class="game-inset health-box"
					aria-label={`체력 ${currentHp} / ${maxHp}`}
					title="현재 체력 / 최대 체력"
				>
					<div class="health-head">
						<span class="health-label">
							<Heart size={16} fill="currentColor" strokeWidth={1.5} aria-hidden="true" />
							체력
						</span>
						<strong>{currentHp}<small> / {maxHp}</small></strong>
					</div>
					<div class="game-bar" aria-hidden="true">
						<span
							class="game-bar-fill"
							style={`width:${hpPercent}%;--bar-color:${hpPercent <= 25 ? 'var(--red)' : '#c46569'}`}
						></span>
					</div>
				</div>
				<ChestStash count={data.game.battle.chests.length} href="/quiz" />
			</div>
			{#if recoverySeconds > 0}
				<button class="button explore" disabled
					>탈진 · 회복 중 {Math.floor(recoverySeconds / 60)}분 {recoverySeconds % 60}초</button
				>
			{:else}
				<a class="button explore" href={resolve('/quiz')}>
					<Swords size={20} aria-hidden="true" />
					던전 학습
				</a>
			{/if}

			<small class="total">누적 {summary.totalReviewCount}개 학습</small>
		</section>
		<section class="game-card ranking" aria-labelledby="ranking-title">
			<header>
				<h2 id="ranking-title">어휘 레벨 순위</h2>
				<span class="game-pill">전체 {data.ranking.length}명</span>
			</header>
			<ol class="ranking-list">
				{#each data.ranking as entry, index (index)}
					<li class:current-user={entry.isCurrentUser}>
						<span class="rank" data-rank={entry.rank <= 3 ? entry.rank : undefined}
							>{entry.rank}</span
						>
						<span class="ranking-name"
							>{entry.name}{#if entry.isCurrentUser}
								<span class="game-pill soft me-badge">나</span>{/if}</span
						>
						<span class="studied-count">{entry.studiedCount}개 학습</span>
						<strong>{(Math.floor(entry.level * 100) / 100).toFixed(2)}</strong>
					</li>
				{/each}
			</ol>
		</section>
	</div>
	<Forge
		game={data.game}
		currentLevel={data.user.currentLevel}
		{form}
		onMaxHpChange={(value, revision) => (savedMaxHp = { value, revision })}
	/>
</div>

<footer>
	<small class="account">{data.user.email}</small>
	{#if $pwaInstallPrompt}
		<button class="button" onclick={requestPwaInstall}>
			<Download aria-hidden="true" />
			앱 설치하기
		</button>
	{:else if showIosInstallOption}
		<button
			class="button"
			onclick={() => (showIosInstallHelp = !showIosInstallHelp)}
			aria-expanded={showIosInstallHelp}
			aria-controls="ios-install-help"
		>
			<Download aria-hidden="true" />
			앱 설치하기
		</button>
	{/if}
	<button class="button secondary" onclick={() => signOut()}>로그아웃</button>
</footer>

{#if showIosInstallHelp}
	<aside id="ios-install-help" class="game-card install-help" aria-labelledby="install-help-title">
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

<small class="app-version">word-quest v{version}</small>

<style>
	.adventure-status {
		display: flex;
		align-items: center;
		gap: 0.65rem;
		margin-bottom: 0.9rem;
	}
	.health-box {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 0.35rem;
		padding: 0.5rem 0.7rem;
	}
	.health-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		font-size: var(--text-xs);
		color: var(--ink-soft);
	}
	.health-label {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		color: #c46569;
		font-weight: 700;
	}
	.health-head strong {
		color: var(--ink);
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
	}
	.health-head strong small {
		color: var(--ink-soft);
		font-size: var(--text-xs);
		font-weight: 400;
	}
	.dashboard {
		display: grid;
		grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
		align-items: start;
		gap: var(--spacing-5);
	}

	.record {
		display: grid;
		gap: var(--spacing-5);
		min-width: 0;
	}

	.ranking,
	.overview {
		padding: clamp(var(--spacing-4), 3vw, var(--spacing-6));
	}
	.ranking h2 {
		margin: 0;
		font-size: var(--text-lg);
	}
	.ranking-list {
		list-style: none;
		padding: 0;
		margin: 0.8rem 0 0;
		max-height: 18rem;
		overflow-y: auto;
	}
	.ranking-list li {
		display: grid;
		grid-template-columns: 1.85rem minmax(0, 1fr) auto auto;
		align-items: center;
		gap: 0.5rem;
		padding: 0.5rem 0.55rem;
		border-bottom: 1px solid var(--line);
		font-size: 0.9rem;
	}
	.ranking-list li:last-child {
		border-bottom: 0;
	}
	.ranking-list .current-user {
		border: var(--border);
		border-radius: var(--radius-md);
		background: var(--paper);
		box-shadow: 0 2px 0 var(--paper-deep);
	}
	.rank {
		display: grid;
		place-items: center;
		width: 1.7rem;
		height: 1.7rem;
		border: var(--border);
		border-radius: 50%;
		background: var(--paper-deep);
		color: var(--ink-soft);
		font-size: var(--text-xs);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.rank[data-rank='1'] {
		border-color: #d3b26a;
		background: #f2dfb1;
		color: #7a5216;
	}
	.rank[data-rank='2'] {
		border-color: #c5bfb4;
		background: #eae6de;
		color: #565047;
	}
	.rank[data-rank='3'] {
		border-color: #cca786;
		background: #edd7c2;
		color: #784b2a;
	}
	.ranking-name {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		flex-wrap: wrap;
		overflow-wrap: anywhere;
	}
	.me-badge {
		padding: 0.05rem 0.4rem;
		font-size: 0.68rem;
	}
	.studied-count {
		color: var(--ink-soft);
		font-size: var(--text-xs);
		white-space: nowrap;
	}
	.ranking-list strong {
		color: var(--brown);
		font-variant-numeric: tabular-nums;
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
	}

	h1 {
		display: grid;
		gap: var(--spacing-2);
		margin: 0;
		color: var(--ink-soft);
		font-size: var(--text-base);
	}

	h1 strong {
		color: var(--brown);
		font-size: var(--text-4xl);
		font-variant-numeric: tabular-nums;
		line-height: 1;
	}
	.counts {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.5rem;
		margin: 1rem 0 1.2rem;
	}
	.counts strong {
		font-size: 1.4rem;
		color: var(--brown);
		font-variant-numeric: tabular-nums;
	}
	.explore {
		width: 100%;
		padding: 0.75rem;
		font-size: var(--text-lg);
	}
	.total {
		display: block;
		text-align: center;
		margin-top: 0.65rem;
		font-size: var(--text-xs);
		color: var(--ink-soft);
	}
	.account {
		margin-right: auto;
		overflow-wrap: anywhere;
		color: var(--ink-soft);
		font-size: var(--text-xs);
	}
	footer {
		margin-top: 1.4rem;
		padding-top: var(--spacing-4);
		border-top: 1px dashed var(--line);
		align-items: center;
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--spacing-3);
	}

	footer :global(svg) {
		width: 1.1em;
		height: 1.1em;
	}

	.install-help {
		display: grid;
		gap: var(--spacing-3);
		margin-top: var(--spacing-5);
		padding-block: var(--spacing-4);
		padding-inline: var(--spacing-5);
		background: var(--paper);
	}

	.install-help :is(h2, ol) {
		margin: 0;
	}

	.install-help ol {
		display: grid;
		gap: var(--spacing-2);
		padding-left: var(--spacing-5);
	}

	.app-version {
		display: block;
		margin-top: var(--spacing-5);
		color: var(--ink-soft);
		text-align: right;
	}

	@media (max-width: 48rem) {
		.dashboard {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
