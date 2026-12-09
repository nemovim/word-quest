<script lang="ts">
	import { onDestroy, tick } from 'svelte';

	import type {
		BattleView,
		CombatUpdate,
		PlayerHealth,
		StudyReward
	} from '$lib/shared/types/combat.type';

	import BattleArena from '$lib/components/BattleArena.svelte';
	import ChestStash from '$lib/components/ChestStash.svelte';
	import ResourceIcon from '$lib/components/ResourceIcon.svelte';
	import { createGameAudio } from '$lib/shared/utils/game-audio.util';
	import {
		GOLEM_STONE_DROP_CHANCE,
		monsterStats,
		NORMAL_CHEST_DROP_CHANCE,
		RESOURCE_YIELD_KINDS,
		RESOURCE_YIELD_NAMES
	} from '$lib/shared/utils/game.util';
	let {
		game,
		combat,
		onUpdate
	}: {
		game: {
			revision: number;
			player?: PlayerHealth;
			attack: number;
			comboRate: number;
			comboCount: number;
			gold: number;
			iron: number;
			stones: number;
			silver?: number;
			hitGold?: number;
			battle: BattleView;
		};
		combat: CombatUpdate | null;
		onUpdate: (value: CombatUpdate) => void;
	} = $props();
	const battle = $derived(combat?.battle ?? game.battle);
	const wallet = $derived(combat?.wallet ?? game);
	const resources = $derived(
		RESOURCE_YIELD_KINDS.map((kind) => ({
			kind,
			name: RESOURCE_YIELD_NAMES[kind],
			amount: wallet[kind] ?? 0
		}))
	);
	const reward = $derived(combat?.reward);
	const player = $derived(combat?.player ?? game.player);
	const comboCount = $derived(combat?.comboCount ?? game.comboCount);
	let sound = $state(false);
	const showSoundOptions = false;
	let phase = $state<'idle' | 'charging' | 'reveal'>('idle');
	let loot = $state<StudyReward | null>(null);
	let revealedCount = $state(0);
	let lastRevealAt = 0;
	const rewards = $derived(
		loot
			? [
					{ key: 'gold', name: '골드', amount: loot.gold },
					{ key: 'iron', name: '철', amount: loot.iron },
					{ key: 'silver', name: '은', amount: loot.silver ?? 0 },
					{ key: 'stones', name: '강화석', amount: loot.stones }
				].filter((item) => item.amount > 0)
			: []
	);
	const remainingReveals = $derived(rewards.length - revealedCount);
	const currentDrop = $derived(rewards[revealedCount - 1]);
	const rareRevealed = $derived(
		rewards.slice(0, revealedCount).some((item) => item.key === 'stones')
	);
	function revealNext() {
		if (phase !== 'reveal' || remainingReveals <= 0 || Date.now() - lastRevealAt < 450) return;
		lastRevealAt = Date.now();
		revealedCount += 1;
		if (sound) audio.play(currentDrop?.key === 'stones' ? 'rare' : 'loot');
	}
	let openingId = $state<string | null>(null);
	let message = $state('');
	let chestTrigger = $state<HTMLButtonElement>();
	let soundButton = $state<HTMLButtonElement>();
	let chestDialog = $state<HTMLDialogElement>();
	$effect(() => {
		if (!chestDialog) return;
		if (phase !== 'idle' && !chestDialog.open) chestDialog.showModal();
		else if (phase === 'idle' && chestDialog.open) chestDialog.close();
	});
	let alive = true;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let finishWait: (() => void) | undefined;
	const audio = createGameAudio();
	$effect(() => {
		if (reward?.damage && sound) audio.play(reward.combo ? 'combo' : 'hit');
	});
	onDestroy(() => {
		alive = false;
		clearTimeout(timer);
		finishWait?.();
		audio.close();
	});
	async function open() {
		if (phase === 'charging') return;
		const id = openingId ?? battle.chests[0]?.id;
		if (!id) return;
		openingId = id;
		phase = 'charging';
		loot = null;
		revealedCount = 0;
		lastRevealAt = 0;
		message = '';
		if (sound) {
			audio.unlock();
			audio.play('loot');
		}
		try {
			const request = fetch('/api/game/chest', {
				method: 'POST',
				signal: AbortSignal.timeout(15000),
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ id })
			}).then(async (response) => {
				if (!response.ok) throw new Error('상자를 열지 못했어요. 다시 눌러 주세요.');
				return (await response.json()) as CombatUpdate;
			});
			const wait = new Promise<void>((resolve) => {
				finishWait = resolve;
				timer = setTimeout(
					resolve,
					window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1750
				);
			});
			const [result] = await Promise.all([request, wait]);
			if (!alive) return;
			loot = result.reward;
			phase = 'reveal';
			onUpdate(result);
			if (sound) audio.play('loot');
		} catch (error) {
			if (!alive) return;
			phase = 'idle';
			message = error instanceof Error ? error.message : '다시 시도해 주세요.';
		}
	}
	async function dismiss() {
		phase = 'idle';
		openingId = null;
		loot = null;
		await tick();
		(chestTrigger ?? soundButton)?.focus();
	}
</script>

<aside class="game-card dungeon-hud" aria-label="몬스터 전투">
	<div class="status-header">
		<div class="status-summary">
			<div class="resource-strip" aria-label="보유 자원">
				{#each resources as resource (resource.kind)}
					<div
						class="game-pill resource"
						class:reward={resource.kind === 'gold'}
						aria-label={`${resource.name} ${resource.amount}`}
						title={resource.name}
					>
						<span class="resource-icon" aria-hidden="true"
							><ResourceIcon kind={resource.kind} /></span
						>
						<b>{resource.amount.toLocaleString()}</b>
					</div>
				{/each}
			</div>
			{#if player}
				<div class="explorer" class:danger={player.hp <= 25}>
					<span class="game-pill" class:danger={player.hp <= 25}
						>{player.hp === 0 ? '탈진 · 회복 중' : '탐험 중'}</span
					>
					{#key combat?.revision ?? game.revision}<div
							class="game-pill vitality"
							class:hurt={!!reward?.playerDamage}
							role="meter"
							aria-label="내 체력"
							aria-valuemin={0}
							aria-valuemax={player.maxHp}
							aria-valuenow={player.hp}
						>
							<span class="heart" aria-hidden="true">♥</span><b>{player.hp}</b><small
								>/ {player.maxHp}</small
							>
							{#if reward?.playerDamage}
								<b class="taken">−{reward.playerDamage}</b>
							{:else if reward?.playerHealing}
								<b class="restored">+{reward.playerHealing}</b>
							{/if}
						</div>{/key}
				</div>
			{/if}
		</div>
		{#if phase === 'idle' && (battle.chests.length || openingId)}
			<div class="stash-corner">
				<ChestStash
					count={battle.chests.length}
					bossCount={battle.chests.filter((c) => c.boss).length}
					onOpen={open}
					bind:trigger={chestTrigger}
				/>
			</div>
		{/if}
	</div>

	<BattleArena {battle} {reward} eventId={combat?.revision ?? 0} />
	{#key combat}
		<div class="game-inset feedback" role="status">
			{#if reward?.clear || reward?.damage || reward?.playerDamage || reward?.healing}
				<span
					class="game-pill"
					class:success={!!reward?.damage || !!reward?.clear}
					class:danger={!!reward?.playerDamage}
				>
					{reward?.clear
						? '처치 성공'
						: reward?.damage
							? '명중'
							: reward?.playerDamage
								? '몬스터 반격'
								: '몬스터 회복'}
				</span>
				{#if reward?.combo}
					<span class="game-pill">{reward.combo}연계 +{reward.comboBonus}</span>
				{/if}
				{#if reward?.gold}
					<span class="game-pill reward">골드 +{reward.gold}</span>
				{/if}
				{#if reward?.iron}
					<span class="game-pill">철 +{reward.iron}</span>
				{/if}
				{#if reward?.silver}
					<span class="game-pill">은 +{reward.silver}</span>
				{/if}
				{#if reward?.stones}
					<span class="game-pill">강화석 +{reward.stones}</span>
				{/if}
				{#if reward?.chest}
					<span class="game-pill reward">보물상자 발견</span>
				{/if}
				{#if reward?.playerDamage}
					<span class="game-pill danger">체력 −{reward.playerDamage}</span>
				{/if}
				{#if reward?.healing}
					<span class="game-pill">몬스터 회복 +{reward.healing}</span>
				{/if}
			{/if}
		</div>
	{/key}
	<div class="battle-tools">
		{#if showSoundOptions}
			<button
				bind:this={soundButton}
				class="game-pill sound"
				type="button"
				aria-pressed={sound}
				onclick={() => {
					sound = !sound;
					if (sound) audio.unlock();
				}}>소리 {sound ? '켜짐' : '꺼짐'}</button
			>
		{/if}
		<details>
			<summary class="game-pill">전투 정보</summary>
			<div class="combat-stats">
				<div class="stat-tile"><small>공격력</small><b>{game.attack}</b></div>
				<div class="stat-tile"><small>연계율</small><b>{game.comboRate.toFixed(1)}%</b></div>
				<div class="stat-tile"><small>연속 정답</small><b>{comboCount}회</b></div>
				<div class="stat-tile">
					<small>명중 골드</small>
					<b>+{(combat?.hitGold ?? game.hitGold ?? 1) * (battle.boss ? 2 : 1)}</b>
				</div>
				<div class="stat-tile">
					<small>처치 배율</small>
					<b>×{monsterStats(battle.level ?? 10).rewardMultiplier.toFixed(2)}</b>
				</div>
				<div class="stat-tile"><small>상자 확률</small><b>{NORMAL_CHEST_DROP_CHANCE}%</b></div>
			</div>
			<ul class="combat-notes">
				<li>
					오답 피해: 단어 레벨 ×{battle.boss ? 3 : 2} · 넘기기: 일반 반격 + 몬스터 회복 ×3
				</li>
				<li>체력은 1분마다 2씩 회복되며, 탈진 시 10분간 휴식이 필요합니다.</li>
				<li>
					슬라임은 골드, 버섯은 철, 박쥐는 은, 골렘은 {GOLEM_STONE_DROP_CHANCE}% 확률로 강화석,
					보스는 전 자원 + 보물상자를 줍니다.
				</li>
			</ul>
		</details>
	</div>

	{#if message}<p role="alert">{message}</p>{/if}
</aside>

{#snippet treasure()}
	<div class="treasure" class:charging={phase === 'charging'} class:revealed={phase === 'reveal'}>
		<div class="rays" aria-hidden="true"></div>
		<button
			bind:this={chestTrigger}
			class="chest"
			type="button"
			onclick={() => (phase === 'reveal' ? revealNext() : open())}
			disabled={phase === 'charging' || (phase === 'reveal' && remainingReveals === 0)}
			aria-label={phase === 'charging'
				? '보물상자 여는 중'
				: phase === 'reveal'
					? '다음 보물 공개'
					: '보물상자 열기'}
		>
			<span class="lid"></span><span class="box"></span><span class="lock"></span>
		</button>
		{#if phase === 'reveal' && loot}
			<span class="remaining" role="status"
				>남은 공개 <b>{remainingReveals}</b> / {rewards.length}</span
			>
			{#key revealedCount}
				{#if currentDrop}
					<div class="burst" aria-hidden="true">
						{#each Array.from({ length: 12 }) as _, i (i)}<i
								style={`--angle:${i * 30}deg;--delay:${(i % 3) * 40}ms`}
							></i>{/each}
					</div>
					<strong class="treasure-title"
						>{currentDrop.key === 'stones'
							? '희귀 보물 발견!'
							: `${currentDrop.name} 획득!`}</strong
					>
					<div class="loot" role="status">
						<span class:gem={currentDrop.key === 'stones'}
							><ResourceIcon kind={currentDrop.key} /><b>+{currentDrop.amount}</b><small
								>{currentDrop.name}</small
							></span
						>
					</div>
				{:else}
					<strong class="treasure-title">어떤 보물이 들어 있을까요?</strong>
					<div class="mystery" aria-hidden="true">✦ ? ✦</div>
				{/if}
			{/key}
			{#if remainingReveals > 0}
				<button class="button secondary collect" type="button" onclick={revealNext}
					>화면을 눌러 {revealedCount ? '다음 보물' : '첫 보물'} 공개</button
				>
			{:else}
				<div class="collected" aria-label="획득한 보물">
					{#each rewards as item (item.key)}<span
							><ResourceIcon kind={item.key} /> {item.name} +{item.amount}</span
						>{/each}
				</div>
				<button class="button secondary collect" type="button" onclick={dismiss}
					>{battle.chests.length
						? `다음 상자 · ${battle.chests.length}개 남음`
						: '좋아, 계속 모험하기'}</button
				>
			{/if}
		{:else}<strong class="treasure-title"
				>{phase === 'charging'
					? '안에서 무언가 빛나고 있어요…'
					: '보물상자를 눌러 열어보세요'}</strong
			><small>{battle.chests.length}개 보관 중 · 열기 비용 없음</small>{/if}
		{#if message}<p role="alert">{message}</p>{/if}
	</div>
{/snippet}
<dialog
	bind:this={chestDialog}
	class="chest-dialog"
	class:rare={rareRevealed}
	class:tap-reveal={phase === 'reveal' && remainingReveals > 0}
	aria-label="보물상자 개봉"
	oncancel={(event) => {
		if (phase === 'charging' || remainingReveals > 0) event.preventDefault();
		else dismiss();
	}}
>
	{#if phase !== 'idle'}{@render treasure()}{/if}
	{#if phase === 'reveal' && remainingReveals > 0}
		<button
			class="reveal-background"
			type="button"
			tabindex="-1"
			aria-label="화면을 눌러 다음 보물 공개"
			onclick={revealNext}
		></button>
	{/if}
</dialog>

<style>
	.status-header {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
	}
	.status-summary {
		flex: 1;
		min-width: 0;
	}
	.resource-strip {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		margin-bottom: 0.5rem;
	}
	.resource {
		padding: 0.2rem 0.55rem;
		min-width: 0;
	}
	.resource-icon {
		font-size: 1rem;
	}
	.resource b {
		overflow-wrap: anywhere;
	}
	@media (max-width: 400px) {
		.resource {
			gap: 0.2rem;
			padding: 0.16rem 0.45rem;
		}
		.resource-icon {
			font-size: 0.85rem;
		}
	}
	.explorer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding-bottom: 0.45rem;
		margin-bottom: 0.55rem;
		border-bottom: 1px dashed var(--line);
		font-size: var(--text-xs);
		color: var(--ink-soft);
	}
	.vitality {
		align-items: baseline;
		gap: 0.25rem;
		padding: 0.14rem 0.55rem;
	}
	.vitality b {
		font-size: 1rem;
		color: var(--ink);
	}
	.heart,
	.danger .vitality b {
		color: var(--red);
	}
	.vitality small {
		font-size: var(--text-xs);
	}
	.vitality .taken,
	.vitality .restored {
		font-size: 0.85rem;
		margin-left: 0.3rem;
	}
	.vitality .taken {
		color: var(--red);
		display: inline-block;
		margin-right: 0.5rem;
		animation: taken 0.65s ease-out;
	}
	.vitality .restored {
		color: var(--green-strong);
	}

	.hurt {
		animation: hurt 0.45s ease-out;
	}
	@keyframes hurt {
		25%,
		65% {
			transform: translateX(-5px);
		}
		45%,
		85% {
			transform: translateX(5px);
		}
	}
	@keyframes taken {
		from {
			transform: scale(1.7);
		}
		to {
			transform: scale(1);
		}
	}

	.battle-tools {
		display: flow-root;
		margin-top: var(--spacing-3);
		font-size: var(--text-xs);
	}
	.battle-tools details {
		color: var(--ink-soft);
	}
	.battle-tools summary {
		padding: 0.22rem 0.65rem;
	}
	.combat-stats {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.4rem;
		margin: 0.55rem 0 0.45rem;
	}
	.combat-stats .stat-tile {
		gap: 0.1rem;
		padding: 0.35rem 0.5rem;
		border-radius: var(--radius-sm);
	}
	.combat-stats small {
		font-size: 0.68rem;
		color: var(--ink-soft);
	}
	.combat-stats b {
		font-size: 0.85rem;
		color: var(--brown);
		font-variant-numeric: tabular-nums;
	}
	.combat-notes {
		margin: 0;
		padding-left: 1.1rem;
		display: grid;
		gap: 0.2rem;
		line-height: 1.45;
	}
	.stash-corner {
		flex-shrink: 0;
	}
	.feedback:empty {
		display: none;
	}
	.feedback {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0.35rem;
		margin-top: 0.6rem;
		padding: 0.45rem 0.65rem;
		font-size: var(--text-xs);
	}

	.chest-dialog {
		position: fixed;
		inset: 0;
		margin: 0;
		padding: 0;
		width: 100%;
		height: 100%;
		max-width: none;
		max-height: none;
		border: 0;
		overflow: auto;
		color: var(--ink);
		background: radial-gradient(ellipse at 50% 40%, #fff7dc, #ecd2ac 75%);
	}
	.chest-dialog::backdrop {
		background: #68472499;
		backdrop-filter: blur(8px);
	}
	.chest-dialog .treasure {
		min-height: 100%;
		margin: 0;
		border-radius: 0;
		padding: max(2rem, env(safe-area-inset-top)) 1rem max(2rem, env(safe-area-inset-bottom));
		align-content: center;
		gap: 1.4rem;
		background: transparent;
		overflow: hidden;
	}
	.reveal-background {
		position: fixed;
		inset: 0;
		border: 0;
		padding: 0;
		background: transparent;
	}
	.chest-dialog.tap-reveal .treasure {
		z-index: 1;
		pointer-events: none;
	}
	.chest-dialog.tap-reveal .treasure button {
		pointer-events: auto;
	}
	.chest-dialog .chest {
		scale: 1.8;
		margin: 40px 0 48px;
	}
	.chest-dialog .charging .chest {
		animation:
			grand-rattle 0.2s 1s infinite alternate,
			levitate 1.75s ease-in-out both;
	}
	.chest-dialog .revealed .chest {
		animation: chest-impact 0.6s both;
	}
	.chest-dialog .rays {
		width: min(110vw, 800px);
		height: min(110vw, 800px);
		top: 40%;
		left: 50%;
		translate: -50% -50%;
		background: repeating-conic-gradient(#eac47880 0deg 10deg, transparent 10deg 30deg);
	}
	.chest-dialog .charging .rays {
		opacity: 0.5;
		animation: light-gather 1.75s ease-in both;
	}
	.chest-dialog .revealed .rays {
		animation: shine 14s linear infinite;
	}
	.chest-dialog .treasure-title {
		font-size: clamp(1.25rem, 4vw, 2rem);
		text-align: center;
	}
	.chest-dialog .loot {
		gap: clamp(0.5rem, 3vw, 1.3rem);
	}
	.chest-dialog .loot > span {
		min-width: clamp(78px, 20vw, 120px);
		padding: 1rem 0.7rem;
		font-size: 2rem;
		box-shadow:
			0 5px 0 #c8a47040,
			0 10px 25px #b68b3820;
		animation-duration: 0.65s;
	}
	.chest-dialog .loot > span:nth-child(2) {
		animation-delay: 0.3s;
	}
	.chest-dialog .loot > span:nth-child(3) {
		animation-delay: 0.65s;
	}
	.chest-dialog .loot b {
		font-size: 1.6rem;
	}
	.chest-dialog .burst {
		top: 37%;
	}
	.chest-dialog .burst i {
		width: 9px;
		height: 14px;
		animation-name: grand-burst;
		animation-duration: 1.2s;
	}
	.chest-dialog .collect {
		padding: 0.8rem 1.5rem;
		border: var(--border);
		border-radius: 2rem;
		font-size: var(--text-base);
		animation: none;
	}
	@keyframes grand-rattle {
		from {
			rotate: -5deg;
		}
		to {
			rotate: 5deg;
		}
	}
	@keyframes levitate {
		from {
			transform: translateY(25px);
			opacity: 0.4;
		}
		60% {
			transform: translateY(-10px);
			opacity: 1;
		}
		to {
			transform: translateY(-10px);
			filter: drop-shadow(0 0 18px #e0a83b);
		}
	}
	@keyframes light-gather {
		from {
			transform: scale(1.4) rotate(-15deg);
			opacity: 0;
		}
		to {
			transform: scale(0.8) rotate(15deg);
			opacity: 0.65;
		}
	}
	@keyframes chest-impact {
		0% {
			transform: translateY(-10px);
		}
		35% {
			transform: scale(1.15);
			filter: drop-shadow(0 0 25px #eac36c);
		}
		to {
			transform: none;
		}
	}
	@keyframes grand-burst {
		from {
			opacity: 1;
			transform: rotate(var(--angle)) translateY(-40px);
		}
		to {
			opacity: 0;
			transform: rotate(var(--angle)) translateY(-320px) rotate(120deg);
		}
	}

	.dungeon-hud {
		padding: var(--spacing-3);
	}

	.sound {
		float: inline-end;
		min-height: 28px;
	}

	.sound[aria-pressed='true'] {
		background: var(--brown-soft);
	}

	small {
		color: var(--ink-soft);
		font-size: var(--text-xs);
	}

	.treasure {
		overflow: hidden;
		position: relative;
		display: grid;
		justify-items: center;
		gap: 0.65rem;
		margin-top: 1rem;
		padding: 1.3rem 0.5rem;
		border-radius: var(--radius-md);
		background: radial-gradient(ellipse at 50% 35%, #fff1ce, var(--paper-deep) 75%);
		isolation: isolate;
	}
	.chest {
		position: relative;
		width: 100px;
		height: 90px;
		border: 0;
		background: transparent;
		filter: drop-shadow(0 8px 5px #71512330);
		transition: transform 0.2s;
	}
	.chest:enabled:hover {
		transform: translateY(-4px) rotate(-3deg);
	}
	.chest:focus-visible {
		outline: 3px solid #6b4c24;
		outline-offset: 5px;
		border-radius: 10px;
	}
	.box {
		position: absolute;
		left: 8px;
		bottom: 5px;
		width: 84px;
		height: 47px;
		border: 5px solid #e6b957;
		border-radius: 4px 4px 10px 10px;
		background: repeating-linear-gradient(0deg, #8d522f 0 13px, #734326 13px 16px);
	}
	.lid {
		position: absolute;
		z-index: 2;
		left: 8px;
		top: 15px;
		width: 84px;
		height: 28px;
		border: 5px solid #efc86c;
		border-radius: 16px 16px 3px 3px;
		background: #aa6d39;
		transform-origin: 50% 100%;
	}
	.lock {
		position: absolute;
		z-index: 3;
		width: 14px;
		height: 19px;
		background: #ffdb75;
		border: 3px solid #c89033;
		border-radius: 4px;
		top: 38px;
		left: 40px;
	}
	.charging .chest {
		animation:
			rattle 0.16s infinite alternate,
			charge 1s ease-in forwards;
	}
	.charging .lock {
		box-shadow: 0 0 20px #fff6aa;
	}
	.revealed .lid {
		animation: lid-open 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) both;
	}
	.revealed .lock {
		opacity: 0;
	}
	.rays {
		position: absolute;
		pointer-events: none;
		z-index: -1;
		width: 230px;
		height: 230px;
		top: -40px;
		border-radius: 50%;
		background: repeating-conic-gradient(#ffdb7770 0deg 12deg, transparent 12deg 30deg);
		opacity: 0;
	}
	.revealed .rays {
		opacity: 1;
		animation: shine 8s linear infinite;
	}
	.rare .treasure {
		background: radial-gradient(ellipse at 50% 35%, #ffe9af, var(--paper-deep));
	}
	.rare .rays {
		background: repeating-conic-gradient(#dfb45d75 0deg 12deg, transparent 12deg 30deg);
	}
	.treasure-title {
		font-size: 0.95rem;
		z-index: 1;
	}
	.loot {
		display: flex;
		justify-content: center;
		flex-wrap: wrap;
		gap: 1rem;
		z-index: 1;
	}
	.loot > span {
		display: grid;
		justify-items: center;
		min-width: 62px;
		padding: 0.7rem;
		background: var(--paper);
		border: var(--border);
		border-radius: 0.7rem;
		font-size: 1.5rem;
		animation: loot-pop 0.55s backwards;
	}
	.loot > span:nth-child(2) {
		animation-delay: 0.15s;
	}
	.loot > span:nth-child(3) {
		animation-delay: 0.4s;
	}
	.loot b {
		font-size: 1.15rem;
	}
	.loot .gem {
		border-color: #b78b40;
		box-shadow: 0 0 18px #dcad5470;
	}
	.burst {
		pointer-events: none;
		position: absolute;
		top: 65px;
		left: 50%;
	}
	.burst i {
		position: absolute;
		width: 7px;
		height: 11px;
		border-radius: 2px;
		background: #e9b23b;
		animation: particle 0.8s var(--delay) both;
	}
	.collect {
		margin-top: 0.4rem;
		font-size: 0.85rem;
		z-index: 1;
	}

	@keyframes rattle {
		from {
			rotate: -4deg;
		}
		to {
			rotate: 4deg;
		}
	}
	@keyframes charge {
		to {
			scale: 1.12;
			filter: drop-shadow(0 0 15px #eab94c);
		}
	}
	@keyframes lid-open {
		to {
			transform: translateY(-24px) rotate(-18deg);
		}
	}
	@keyframes shine {
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes loot-pop {
		from {
			opacity: 0;
			transform: translateY(-30px) scale(0.3);
		}
		70% {
			transform: translateY(4px) scale(1.12);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}
	@keyframes particle {
		from {
			opacity: 1;
			transform: rotate(var(--angle)) translateY(0);
		}
		to {
			opacity: 0;
			transform: rotate(var(--angle)) translateY(120px) rotate(100deg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		*,
		*::before,
		*::after {
			animation: none !important;
			transition: none !important;
		}
		.burst {
			display: none;
		}
		.revealed .lid {
			transform: translateY(-24px) rotate(-18deg);
		}
	}
</style>
