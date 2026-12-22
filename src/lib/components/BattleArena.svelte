<script lang="ts">
	import { untrack } from 'svelte';

	import DungeonMonster from './DungeonMonster.svelte';

	import type { BattleView, StudyReward } from '$lib/shared/types/combat.type';

	import { MONSTER_NAMES } from '$lib/shared/utils/game.util';
	let {
		battle,
		reward,
		eventId
	}: {
		battle: BattleView;
		reward?: StudyReward & { healing?: number; playerDamage?: number };
		eventId: number;
	} = $props();
	let shown = $state(untrack(() => ({ ...battle })));
	let defeated = $state(false);
	const percent = $derived(Math.max(0, Math.min(100, (shown.hp / shown.maxHp) * 100)));
	$effect(() => {
		const next = battle;
		const hit = reward;
		const previous = untrack(() => shown);
		if (
			hit?.clear &&
			next.kills > previous.kills &&
			!window.matchMedia('(prefers-reduced-motion: reduce)').matches
		) {
			shown = { ...previous, hp: 0 };
			defeated = true;
			const timer = setTimeout(() => {
				shown = { ...next };
				defeated = false;
			}, 850);
			return () => clearTimeout(timer);
		}
		shown = { ...next };
		defeated = false;
	});
</script>

<div class="game-inset arena" class:boss={shown.boss}>
	<div class="monster-heading">
		<span class="game-pill accent level-badge">Lv.{shown.level ?? 10}</span>
		<h2>{MONSTER_NAMES[shown.kind ?? (shown.boss ? 'guardian' : 'slime')]}</h2>
		{#if shown.boss}<span class="game-pill danger rank">♛ BOSS</span>{/if}
	</div>
	{#key eventId}
		<div
			class="impact-stage"
			class:combo={!!reward?.combo}
			class:hit={!!reward?.damage}
			class:attacking={!!reward?.playerDamage}
		>
			<div class="monster" class:defeated>
				<DungeonMonster boss={shown.boss} kind={shown.kind} />
			</div>
			{#if reward?.damage}
				<div class="fx" aria-hidden="true">
					<i class="cut"></i>{#if reward.combo}<i class="cut cross"></i>{/if}<i class="ring"
					></i>{#each Array.from({ length: 8 }) as _, i (i)}<i
							class="spark"
							style={`--a:${i * 45}deg`}
						></i>{/each}
				</div>
				{#if reward.combo}<div class="combo-burst" aria-hidden="true">
						<span></span>
						{#each Array.from({ length: 10 }) as _, i (i)}<i
								style={`--a:${i * 36}deg;--delay:${(i % 3) * 35}ms`}
							></i>{/each}
					</div>{/if}
				<b class="damage" aria-hidden="true"
					>{#if reward.combo}<small>{reward.combo}연계 · 추가 피해 +{reward.comboBonus}</small
						>{/if}−{reward.damage}</b
				>
			{:else if reward?.healing}
				<b class="damage" aria-hidden="true">+{reward.healing}</b>
			{/if}
		</div>
	{/key}
	<div class="health" class:low={shown.hp > 0 && percent <= 25} class:empty={shown.hp === 0}>
		<div class="hp-label">
			<span class="hp-state"
				>{defeated ? '격파 완료' : percent <= 25 ? '체력 위험' : '몬스터 체력'}</span
			><span><b>{shown.hp.toLocaleString()}</b> / {shown.maxHp.toLocaleString()}</span>
		</div>
		<div
			class="game-bar track"
			role="progressbar"
			aria-label="몬스터 체력"
			aria-valuenow={shown.hp}
			aria-valuemin={0}
			aria-valuemax={shown.maxHp}
		>
			<span class="trail" style={`width:${percent}%`}></span><span
				class="game-bar-fill fill"
				style={`width:${percent}%`}
			></span><span class="ticks"></span>
			{#key eventId}{#if reward?.damage}<span class="bar-impact"></span>{/if}{/key}
		</div>
	</div>
</div>

<style>
	.attacking .monster {
		animation: monster-attack 0.5s ease-in-out;
	}
	@keyframes monster-attack {
		20% {
			transform: translateY(-8px) scale(0.9);
		}
		55% {
			transform: translateY(22px) scale(1.22);
		}
		100% {
			transform: none;
		}
	}

	.arena {
		--bar-color: var(--success);
		display: grid;
		grid-template-columns: 5.75rem minmax(0, 1fr);
		grid-template-rows: 1fr 1fr;
		align-items: center;
		column-gap: 0.9rem;
		padding: var(--spacing-2) var(--spacing-3);
	}
	.arena.boss {
		--bar-color: var(--danger);
		background: var(--gold-soft);
		box-shadow: inset 0 0 0 2px var(--gold);
	}
	.monster-heading {
		grid-column: 2;
		grid-row: 1;
		align-self: end;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.35rem 0.45rem;
		width: 100%;
		padding-bottom: 0.35rem;
	}
	.level-badge {
		flex-shrink: 0;
		padding: 0.16rem 0.5rem;
	}
	.rank {
		padding: 0.12rem 0.45rem;
		font-size: 0.65rem;
	}
	h2 {
		font-size: var(--text-lg);
	}
	.hp-state {
		font-size: var(--text-xs);
		font-weight: var(--weight-bold);
	}
	.impact-stage {
		grid-column: 1;
		grid-row: 1 / 3;
		position: relative;
		width: 5.75rem;
		height: 5.75rem;
		display: grid;
		place-items: center;
		border-radius: 50%;
		background: radial-gradient(
			circle,
			color-mix(in oklch, var(--surface) 85%, transparent) 0%,
			transparent 70%
		);
		isolation: isolate;
	}
	.monster {
		width: 5.75rem;
		height: 5.25rem;
		transform-origin: 50% 85%;
	}
	.fx {
		position: absolute;
		inset: 0;
		pointer-events: none;
		z-index: 2;
	}
	.cut {
		position: absolute;
		top: 40%;
		left: 3%;
		width: 140px;
		height: 9px;
		border-radius: 100%;
		background: #fff5cf;
		border-bottom: 3px solid #c58a37;
		box-shadow: 0 0 12px #ecc275;
		transform: rotate(-35deg);
		animation: slash 0.36s both;
	}
	.cross {
		rotate: 75deg;
		animation-delay: 0.07s;
	}
	.ring {
		position: absolute;
		inset: 12px 30px;
		border: 3px solid #d59a40;
		border-radius: 50%;
		animation: ripple 0.5s both;
	}
	.spark {
		position: absolute;
		top: 50%;
		left: 50%;
		width: 5px;
		height: 10px;
		border-radius: 3px;
		background: #d6a34f;
		animation: sparks 0.5s both;
	}
	.combo-burst {
		position: absolute;
		inset: 0;
		z-index: 1;
		pointer-events: none;
	}
	.combo-burst span {
		position: absolute;
		inset: 18px;
		border: 2px solid #ffe39a;
		border-radius: 50%;
		box-shadow: 0 0 18px #f4be56;
		animation: combo-burst 0.65s both;
	}
	.combo-burst i {
		position: absolute;
		top: 50%;
		left: 50%;
		width: 5px;
		height: 8px;
		border-radius: 3px;
		background: #ffe39a;
		box-shadow: 0 0 8px #f4be56;
		animation: combo-particles 0.62s var(--delay) both;
	}
	.damage {
		position: absolute;
		z-index: 3;
		left: 60%;
		top: 12%;
		color: var(--danger);
		font-size: 1.5rem;
		font-weight: var(--weight-heavy);
		line-height: 1.1;
		text-shadow:
			0 2px var(--surface),
			1px 0 var(--surface);
		pointer-events: none;
		animation: damage 0.95s both;
		white-space: nowrap;
	}
	.damage small {
		display: block;
		font-size: 0.65rem;
		letter-spacing: 0.08em;
		margin-bottom: 0.2rem;
	}
	.hit .monster {
		animation: recoil 0.48s both;
	}
	.combo .monster {
		animation: heavy-recoil 0.6s both;
	}
	.combo .damage {
		color: var(--gold-strong);
		font-size: 2rem;
	}
	.combo .cut {
		height: 13px;
		box-shadow: 0 0 20px #e9b54f;
	}
	.combo .ring {
		border-width: 5px;
	}
	.hit .monster.defeated {
		animation: defeat 0.8s both;
	}
	.health {
		grid-column: 2;
		grid-row: 2;
		align-self: start;
		width: 100%;
	}
	.hp-label {
		display: flex;
		flex-wrap: wrap;
		gap: 0.1rem 0.4rem;
		justify-content: space-between;
		align-items: center;
		font-size: var(--text-xs);
		color: var(--text-soft);
		margin: 0 0.1rem 0.25rem;
		font-variant-numeric: tabular-nums;
	}
	.hp-label b {
		color: var(--primary);
		font-size: 0.85rem;
	}
	.track {
		--bar-height: 0.85rem;
		position: relative;
	}
	.fill,
	.trail {
		position: absolute;
		left: 0;
		top: 0;
		height: 100%;
		border-radius: var(--radius-pill);
	}
	.trail {
		background: var(--gold);
		transition: width 0.6s 0.22s ease-out;
	}
	.fill {
		transition: width 0.18s ease-out;
	}
	.ticks {
		position: absolute;
		inset: 0;
		background: repeating-linear-gradient(
			90deg,
			transparent 0 calc(25% - 1px),
			#fff5db35 calc(25% - 1px) 25%
		);
	}
	.bar-impact {
		position: absolute;
		inset: 0;
		background: #fff1bb;
		animation: bar-hit 0.35s both;
	}
	.low {
		--bar-color: var(--danger);
	}
	.empty .hp-label {
		color: var(--primary);
	}
	@media (max-width: 42rem), (max-height: 500px) {
		.arena {
			grid-template-columns: 4.5rem minmax(0, 1fr);
		}
		.impact-stage {
			width: 4.5rem;
			height: 4.75rem;
		}
		.monster {
			width: 4.5rem;
			height: 4.5rem;
		}
		.monster-heading {
			flex-wrap: wrap;
			gap: 0.2rem 0.35rem;
		}
	}
	@keyframes slash {
		0% {
			opacity: 0;
			transform: rotate(-35deg) translateX(-45px) scaleX(0.2);
		}
		30% {
			opacity: 1;
			transform: rotate(-35deg) scaleX(1.1);
		}
		100% {
			opacity: 0;
			transform: rotate(-35deg) translateX(30px) scaleX(1.2);
		}
	}
	@keyframes recoil {
		0% {
			transform: none;
		}
		16%,
		25% {
			transform: translate(9px, 2px) rotate(9deg) scale(0.9, 1.05);
			filter: brightness(1.25);
		}
		50% {
			transform: translateX(-5px) scale(1.08, 0.92);
		}
		75% {
			transform: translateX(2px);
		}
		100% {
			transform: none;
		}
	}
	@keyframes heavy-recoil {
		12%,
		25% {
			transform: translate(14px, -4px) rotate(15deg) scale(0.82, 1.12);
			filter: brightness(1.4);
		}
		48% {
			transform: translate(-9px, 3px) rotate(-8deg) scale(1.15, 0.85);
		}
		72% {
			transform: translateX(4px) rotate(3deg);
		}
		100% {
			transform: none;
		}
	}
	@keyframes ripple {
		from {
			opacity: 0.8;
			transform: scale(0.3);
		}
		to {
			opacity: 0;
			transform: scale(1.65);
		}
	}
	@keyframes sparks {
		from {
			opacity: 1;
			transform: rotate(var(--a)) translateY(-15px);
		}
		to {
			opacity: 0;
			transform: rotate(var(--a)) translateY(-80px) scale(0.4);
		}
	}
	@keyframes combo-burst {
		from {
			opacity: 0.9;
			transform: scale(0.35);
		}
		to {
			opacity: 0;
			transform: scale(1.4);
		}
	}
	@keyframes combo-particles {
		from {
			opacity: 1;
			transform: rotate(var(--a)) translateY(-18px) scale(1);
		}
		to {
			opacity: 0;
			transform: rotate(var(--a)) translateY(-65px) scale(0.3);
		}
	}
	@keyframes damage {
		0% {
			opacity: 0;
			transform: translateY(10px) scale(0.6);
		}
		20% {
			opacity: 1;
			transform: translateY(-8px) scale(1.25);
		}
		55% {
			opacity: 1;
			transform: translateY(-16px) scale(1);
		}
		100% {
			opacity: 0;
			transform: translateY(-40px) scale(0.9);
		}
	}
	@keyframes defeat {
		20% {
			transform: scale(1.18, 0.85);
			filter: brightness(1.4);
		}
		65%,
		100% {
			transform: translateY(-15px) scale(0.1);
			opacity: 0;
		}
	}
	@keyframes bar-hit {
		from {
			opacity: 0.65;
		}
		to {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		*,
		*::before,
		*::after {
			animation: none !important;
			transition: none !important;
		}
		.fx,
		.combo-burst,
		.bar-impact {
			display: none;
		}
		.damage {
			font-size: 1rem;
			top: 0;
		}
		.combo .damage {
			font-size: 1.2rem;
		}
	}
</style>
