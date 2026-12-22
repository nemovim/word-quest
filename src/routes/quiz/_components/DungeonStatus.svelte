<script lang="ts">
	import { onDestroy, type Snippet } from 'svelte';

	import type { BattleView, CombatUpdate, PlayerHealth } from '$lib/shared/types/combat.type';

	import BattleArena from '$lib/components/BattleArena.svelte';
	import ChestStash from '$lib/components/ChestStash.svelte';
	import HealthBar from '$lib/components/HealthBar.svelte';
	import ResourceStrip from '$lib/components/ResourceStrip.svelte';
	import { createGameAudio } from '$lib/shared/utils/game-audio.util';
	import {
		battleAttack,
		damageCap,
		GOLEM_STONE_DROP_CHANCE,
		monsterStats,
		NORMAL_CHEST_DROP_CHANCE,
		REVIEW_DAMAGE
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
			resourceYield: { attack: number };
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
	const attack = $derived(battleAttack(game.attack, battle.level ?? 10, game.resourceYield.attack));

	let sound = $state(false);
	const audio = createGameAudio();
	onDestroy(audio.close);
	function toggleSound() {
		sound = !sound;
		if (sound) audio.unlock();
	}
	function updateChest(update: CombatUpdate) {
		if (sound) audio.play(update.reward.stones ? 'rare' : 'loot');
		onUpdate(update);
	}
	$effect(() => {
		if (sound && reward?.damage) audio.play(reward.combo || reward.weakPoint ? 'combo' : 'hit');
	});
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
		<ChestStash {battle} onUpdate={updateChest} />
	</div>

	<BattleArena {battle} {reward} eventId={combat?.revision ?? 0} />
	<div class="battle-tools">
		<div role="status">
			<ResourceStrip {wallet} gains={reward}>
				{#if reward?.clear}<span class="game-pill success">처치!</span>{/if}
				{#if reward?.refunded}<span class="game-pill success">체력·연계 복구</span>{/if}
				{#if reward?.chest}<span class="game-pill reward">보물상자 획득!</span>{/if}
			</ResourceStrip>
		</div>
		<button type="button" class="text-button" aria-pressed={sound} onclick={toggleSound}
			>소리 {sound ? '켜짐' : '꺼짐'}</button
		>
		<details class="disclosure">
			<summary>전투 정보</summary>
			<div class="stats">
				<div class="stat-tile">
					<small>공격력</small><b>{attack}</b>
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
					오답과 넘기기는 체력을 최대 {damageCap(battle.boss)} 잃고 연계가 끊겨요.
				</li>
				<li>복습할 때가 된 단어를 한 번에 맞히면 급소를 찔러 피해가 {REVIEW_DAMAGE}배예요.</li>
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
		gap: var(--spacing-3);
	}

	.status-header {
		display: flex;
		align-items: center;
		gap: var(--spacing-3);
		min-height: 1.75rem;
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
		/* The text buttons are taller than the badges; take that slack out of the gaps. */
		margin-block: calc(-1 * var(--spacing-1));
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
		.status-header {
			gap: var(--spacing-2);
		}
	}

	@media (max-height: 500px) {
		.dungeon-hud {
			gap: var(--spacing-2);
		}
	}
</style>
