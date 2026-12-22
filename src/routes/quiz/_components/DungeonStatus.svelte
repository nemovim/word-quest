<script lang="ts">
	import type { BattleView, CombatUpdate, PlayerHealth } from '$lib/shared/types/combat.type';
	import type { Snippet } from 'svelte';

	import BattleArena from '$lib/components/BattleArena.svelte';
	import ChestStash from '$lib/components/ChestStash.svelte';
	import HealthBar from '$lib/components/HealthBar.svelte';
	import ResourceStrip from '$lib/components/ResourceStrip.svelte';
	import {
		battleAttack,
		damageCap,
		GOLEM_STONE_DROP_CHANCE,
		monsterStats,
		NORMAL_CHEST_DROP_CHANCE
	} from '$lib/shared/utils/game.util';
	let {
		game,
		levelLabel,
		showReward,
		combat,
		onUpdate
	}: {
		levelLabel: Snippet;
		showReward: boolean;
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
	const reward = $derived(showReward ? combat?.reward : undefined);
	const player = $derived(combat?.player ?? game.player);
	const comboCount = $derived(combat?.comboCount ?? game.comboCount);
</script>

<aside class="game-card dungeon-hud" aria-label="몬스터 전투">
	<div class="status-header">
		<strong class="game-pill soft level">{@render levelLabel()}</strong>
		{#if player}
			{#key combat?.revision ?? game.revision}
				<div class="vitality" class:hurt={!!reward?.playerDamage}>
					<HealthBar hp={player.hp} maxHp={player.maxHp}>
						{#if reward?.playerDamage}
							<b class="taken">−{reward.playerDamage}</b>
						{:else if reward?.playerHealing}
							<b class="restored">+{reward.playerHealing}</b>
						{/if}
					</HealthBar>
				</div>
			{/key}
		{/if}
		<ChestStash {battle} {onUpdate} />
	</div>

	<BattleArena {battle} {reward} eventId={combat?.revision ?? 0} />
	<div class="battle-tools">
		<div role="status">
			<ResourceStrip {wallet} gains={reward}>
				{#if reward?.clear}<span class="game-pill success">처치!</span>{/if}
			</ResourceStrip>
		</div>
		<details class="disclosure">
			<summary>전투 정보</summary>
			<div class="stats">
				<div class="stat-tile">
					<small>공격력</small><b>{battleAttack(game.attack, battle.level ?? 10)}</b>
				</div>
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
					오답과 넘기기는 체력을 최대 {damageCap(battle.boss)} 잃고 연계가 끊겨요. 방어력에 따라 피해가
					줄어요.
				</li>
				<li>체력은 1분마다 2씩 회복되며, 탈진 후 10분간은 보상 없이 학습할 수 있어요.</li>
				<li>
					슬라임은 골드, 버섯은 철, 박쥐는 은, 골렘은 {GOLEM_STONE_DROP_CHANCE}% 확률로 강화석,
					보스는 전 자원 + 보물상자를 줍니다.
				</li>
			</ul>
		</details>
	</div>
</aside>

<style>
	.dungeon-hud {
		display: grid;
		gap: var(--spacing-2);
		padding: var(--spacing-3);
	}

	.status-header {
		display: flex;
		align-items: center;
		gap: var(--spacing-3);
		min-height: 44px;
	}

	.level {
		flex: none;
	}

	.vitality {
		display: flex;
		flex: 1;
		min-width: 0;
	}

	.taken,
	.restored {
		display: inline-block;
		margin-right: var(--spacing-1);
		font-size: var(--text-sm);
		color: var(--success-strong);
	}

	.taken {
		color: var(--danger);
		animation: taken 0.65s ease-out;
	}

	.hurt {
		animation: hurt 0.45s ease-out;
	}

	.battle-tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0 var(--spacing-2);
	}

	details[open] {
		flex-basis: 100%;
		color: var(--text-soft);
		font-size: var(--text-xs);
	}

	.stats {
		margin-block: var(--spacing-1) var(--spacing-3);
	}

	.stats b {
		font-size: var(--text-sm);
		color: var(--primary);
	}

	.combat-notes {
		display: grid;
		gap: var(--spacing-1);
		margin: 0;
		padding-left: var(--spacing-4);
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
	}

	@media (prefers-reduced-motion: reduce) {
		.taken,
		.hurt {
			animation: none;
		}
	}
	@media (max-width: 42rem), (max-height: 500px) {
		.dungeon-hud {
			padding: var(--spacing-2);
		}

		.status-header {
			gap: var(--spacing-2);
		}
	}
</style>
