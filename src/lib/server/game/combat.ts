import { randomInt, randomUUID } from 'node:crypto';

import { error } from '@sveltejs/kit';

import type {
	BattleView,
	CombatUpdate,
	PlayerHealth,
	RunSummary,
	StudyReward
} from '$lib/shared/types/combat.type';
import type { User } from '$lib/shared/types/user.type';

import {
	GameModel,
	changedGameFields,
	createInitialGameState,
	gameProgressView,
	readGameState,
	withUpgradeRate,
	type Battle,
	type GameSnapshot,
	type GameState
} from '$lib/server/game/state';
import {
	monsterStats,
	pickMonster,
	monsterLevel,
	battleAttack,
	incomingDamage,
	chestMaterialAmount,
	NORMAL_CHEST_DROP_CHANCE,
	RECOVERY_MS,
	RESOURCE_YIELD_KINDS,
	REVIEW_DAMAGE,
	GOLEM_STONE_DROP_CHANCE,
	CHEST_STONE_GOLD_DIVISOR,
	CHEST_COMMON_RESOURCE_BOOST,
	WINDOW_MS
} from '$lib/shared/utils/game.util';

function spawnMonster(level: number) {
	const kind = pickMonster(randomInt(100));
	const boss = kind === 'guardian';
	const stats = monsterStats(monsterLevel(level), boss);
	return { kind, boss, level: stats.level, hp: stats.maxHp, maxHp: stats.maxHp };
}
export const createFreshBattle = (level: number): Battle => ({
	...spawnMonster(level),
	kills: 0,
	chests: [],
	claims: [],
	opened: {}
});
function battleView(battle: Battle): BattleView {
	const { hp, maxHp, kills, boss, chests } = battle;
	return {
		hp,
		maxHp,
		kills,
		boss,
		chests,
		kind: battle.kind ?? (boss ? 'guardian' : 'slime'),
		level: battle.level ?? 10
	};
}

function combatUpdate(
	state: GameState,
	battle: Battle,
	reward: CombatUpdate['reward']
): CombatUpdate {
	return {
		revision: state.revision,
		hitGold: state.hitGold,
		comboCount: state.comboCount,
		player: state.player,
		reward,
		battle: battleView(battle),
		wallet: { gold: state.gold, iron: state.iron, stones: state.stones, silver: state.silver }
	};
}

async function mutateCombatInternal(
	user: User,
	operation: (state: GameState, battle: Battle) => CombatUpdate['reward'],
	loaded?: GameSnapshot | null
): Promise<{ update: CombatUpdate; state: GameState }> {
	for (let attempt = 0; attempt < 5; attempt += 1) {
		let snapshot = attempt === 0 && loaded !== undefined ? loaded : await readGameState(user);
		if (!snapshot) {
			const original = createInitialGameState();
			const inserted = await GameModel.updateOne(
				{ _id: user._id },
				{ $setOnInsert: { state: original, lockUntil: 0 } },
				{ upsert: true }
			);
			if (!inserted.upsertedCount) continue;
			snapshot = { original, state: structuredClone(original) };
		}
		const state = withUpgradeRate(snapshot.state);
		recoverPlayer(state.player);
		const battle = state.battle ?? createFreshBattle(user.currentLevel);
		const cutoff = Date.now() - WINDOW_MS;
		battle.claims = battle.claims.filter((claim) => claim.at > cutoff);
		const reward = operation(state, battle);
		const revision = state.revision;
		state.battle = battle;
		state.revision += 1;
		const saved = await GameModel.updateOne(
			{ _id: user._id, 'state.revision': revision, lockUntil: { $lte: Date.now() } },
			{ $set: changedGameFields(snapshot.original, state) }
		);
		if (saved.modifiedCount === 1) return { update: combatUpdate(state, battle, reward), state };
	}
	error(409, '다른 요청이 진행 중이에요. 잠시 후 다시 시도해 주세요.');
}
async function mutateCombat(
	user: User,
	operation: (state: GameState, battle: Battle) => CombatUpdate['reward'],
	loaded?: GameSnapshot | null
): Promise<CombatUpdate> {
	const { update } = await mutateCombatInternal(user, operation, loaded);
	return update;
}
const emptyReward = (): StudyReward => ({ gold: 0, iron: 0, stones: 0, damage: 0, clear: null });
function applyResourceYield(state: GameState, amount: number, multiplier = 1): number {
	const expected = amount * multiplier * (1 + state.resourceYield.loot / 100);
	if (!Number.isFinite(expected)) error(500, '자원 획득량을 계산하지 못했어요.');
	const whole = Math.floor(expected);
	const fraction = expected - whole;
	const total = whole + (fraction > 0 && randomInt(1000) < fraction * 1000 ? 1 : 0);
	if (!Number.isFinite(total)) error(500, '자원 획득량을 계산하지 못했어요.');
	return total;
}
type MonsterDropKind = 'slime' | 'mushroom' | 'bat' | 'golem';

const ALL_MONSTER_DROP_KINDS: readonly MonsterDropKind[] = ['slime', 'mushroom', 'bat', 'golem'];

function calculateComboBonus(state: GameState, attack: number): number {
	if (state.comboCount < 2 || state.comboRate <= 0) return 0;
	const comboRate = state.comboCount * state.comboRate;
	return Math.max(1, Math.floor((attack * comboRate) / 100));
}

function grantMonsterKindDrop(
	state: GameState,
	kind: MonsterDropKind,
	multiplier: number,
	reward: StudyReward
): void {
	switch (kind) {
		case 'slime': {
			const bonusGold = applyResourceYield(state, 15 + randomInt(11), multiplier);
			reward.gold += bonusGold;
			state.gold += bonusGold;
			return;
		}
		case 'mushroom': {
			const iron = applyResourceYield(state, 6 + randomInt(5), multiplier);
			reward.iron = iron;
			state.iron += iron;
			return;
		}
		case 'bat': {
			const silver = applyResourceYield(state, 1 + randomInt(3), multiplier);
			reward.silver = silver;
			state.silver += silver;
			return;
		}
		case 'golem': {
			if (randomInt(100) < GOLEM_STONE_DROP_CHANCE) {
				const stones = applyResourceYield(state, 1, multiplier);
				reward.stones = stones;
				state.stones += stones;
			}
		}
	}
}

function grantMonsterClearRewards(state: GameState, battle: Battle, reward: StudyReward): void {
	reward.clear = battle.boss ? 'boss' : 'dungeon';
	reward.chest = false;
	const level = battle.level ?? 10;
	const multiplier = monsterStats(level).rewardMultiplier;

	if (battle.boss) {
		for (const kind of ALL_MONSTER_DROP_KINDS) {
			grantMonsterKindDrop(state, kind, multiplier, reward);
		}
		reward.chest = true;
		battle.chests.push({ id: randomUUID(), boss: true, level });
		return;
	}

	grantMonsterKindDrop(state, (battle.kind as MonsterDropKind) ?? 'slime', multiplier, reward);
	if (randomInt(100) < NORMAL_CHEST_DROP_CHANCE) {
		reward.chest = true;
		battle.chests.push({ id: randomUUID(), boss: false, level });
	}
}

function applyKillRecovery(state: GameState, reward: CombatUpdate['reward']): void {
	const player = state.player;
	if (!player || player.hp <= 0 || state.armor.killRecovery <= 0) return;
	const restored = Math.min(state.armor.killRecovery, player.maxHp - player.hp);
	if (restored > 0) {
		player.hp += restored;
		reward.playerHealing = (reward.playerHealing ?? 0) + restored;
	}
}

/** Undoes the damage, broken combo and exhaustion of a miss that turned out to be right. */
function refundMiss(state: GameState, battle: Battle, key: string, reward: CombatUpdate['reward']) {
	const player = state.player;
	const miss = battle.claims.find((claim) => claim.key === `hurt:${key}`);
	if (!player || !miss?.damage || !key.startsWith(`${player.id}:`)) return;
	if (player.hp === 0) {
		// Do not count the rest as healing time, but keep a rest that is already complete.
		if ((player.recoverAt ?? 0) <= Date.now()) player.hp = player.maxHp;
		player.healedAt = Date.now();
		delete player.recoverAt;
	}
	reward.playerHealing = Math.min(miss.damage, player.maxHp - player.hp);
	player.hp += reward.playerHealing;
	state.comboCount = Math.max(state.comboCount, miss.combo ?? 0);
	reward.refunded = true;
	delete miss.damage;
}

export async function rewardStudy(
	user: User,
	key: string,
	sessionId?: string,
	loaded?: GameSnapshot,
	isWeakPoint = false,
	isReview = isWeakPoint
): Promise<CombatUpdate> {
	return mutateCombat(
		user,
		(state, battle) => {
			const reward: CombatUpdate['reward'] = emptyReward();
			refundMiss(state, battle, key, reward);
			if (sessionId) assertPlayer(state, sessionId);
			if (battle.claims.some((claim) => claim.key === `hit:${key}`)) return reward;
			battle.claims.push({ key: `hit:${key}`, at: Date.now() });
			state.comboCount = Math.min(Number.MAX_SAFE_INTEGER, state.comboCount + 1);
			const attack = battleAttack(state.attack, battle.level ?? 10, state.resourceYield.attack);
			const multiplier = isWeakPoint ? REVIEW_DAMAGE : 1;
			const comboBonus = calculateComboBonus(state, attack) * multiplier;
			if (isWeakPoint) reward.weakPoint = true;
			reward.combo = state.comboCount >= 2 ? state.comboCount : 0;
			if (reward.combo) reward.comboBonus = comboBonus;
			reward.damage = Math.min(battle.hp, attack * multiplier + comboBonus);
			battle.hp -= reward.damage;
			reward.gold = state.hitGold * (battle.boss ? 2 : 1);
			state.gold += reward.gold;
			recordHit(state, battle.hp === 0, battle.boss, isReview);
			if (battle.hp === 0) {
				grantMonsterClearRewards(state, battle, reward);
				if (battle.boss) state.victories += 1;
				battle.kills += 1;
				applyKillRecovery(state, reward);
				Object.assign(battle, spawnMonster(user.currentLevel));
			}
			return reward;
		},
		loaded
	);
}
export async function handlePass(
	user: User,
	key: string,
	level = 3,
	sessionId?: string,
	loaded?: GameSnapshot
): Promise<CombatUpdate> {
	return mutateCombat(
		user,
		(state, battle) => {
			if (sessionId) assertPlayer(state, sessionId);
			const reward = { ...emptyReward(), healing: 0, playerDamage: 0, playerCritical: false };
			if (battle.claims.some((claim) => claim.key === `pass:${key}`)) return reward;
			state.comboCount = 0;
			battle.claims.push({ key: `pass:${key}`, at: Date.now() });
			if (sessionId) {
				const player = assertPlayer(state, sessionId);
				reward.playerDamage = damagePlayer(player, level, battle.boss, state.armor.defense);
			}
			return reward;
		},
		loaded
	);
}
const createRun = (): RunSummary => ({
	correct: 0,
	kills: 0,
	bosses: 0,
	reviews: 0,
	bestCombo: 0,
	isRecord: false
});
function recordHit(state: GameState, killed: boolean, boss: boolean, isReview: boolean) {
	const best = state.bestCombo ?? 0;
	state.bestCombo = Math.max(best, state.comboCount);
	if (!state.player) return;
	const run = (state.player.run ??= createRun());
	run.correct += 1;
	if (isReview) run.reviews = (run.reviews ?? 0) + 1;
	run.bestCombo = Math.max(run.bestCombo, state.comboCount);
	if (best > 0 && state.comboCount > best) run.isRecord = true;
	if (killed) run.kills += 1;
	if (killed && boss) run.bosses += 1;
}
function recoverPlayer(player?: PlayerHealth) {
	if (!player || player.hp <= 0) return;
	const now = Date.now();
	player.healedAt ??= now;
	if (player.hp >= player.maxHp) {
		player.healedAt = now;
		return;
	}
	const minutes = Math.max(0, Math.floor((now - player.healedAt) / 60000));
	player.hp = Math.min(player.maxHp, player.hp + minutes * 2);
	player.healedAt = player.hp === player.maxHp ? now : player.healedAt + minutes * 60000;
}
function damagePlayer(player: PlayerHealth, level: number, boss: boolean, defense: number) {
	const reduced = incomingDamage(level, boss, defense, randomInt(1000) / 1000);
	const damage = Math.min(player.hp, reduced);
	player.hp -= damage;
	if (player.hp === 0) player.recoverAt = Date.now() + RECOVERY_MS;
	return damage;
}
function assertRecovered(state: GameState) {
	if (state.player?.hp === 0 && (state.player.recoverAt ?? 0) > Date.now()) {
		const seconds = Math.ceil((state.player.recoverAt! - Date.now()) / 1000);
		error(
			429,
			`탈진하여 회복 중이에요. ${Math.floor(seconds / 60)}분 ${seconds % 60}초 후 다시 출발할 수 있어요.`
		);
	}
}
function assertPlayer(state: GameState, sessionId: string) {
	assertRecovered(state);
	if (!state.player || state.player.id !== sessionId || state.player.hp <= 0)
		error(409, '탐험이 종료되었어요. 대시보드에서 다시 출발해 주세요.');
	return state.player;
}
export async function readExploration(
	user: User,
	sessionId: string,
	practice = false,
	recheck = false
): Promise<GameSnapshot> {
	const snapshot = await readGameState(user);
	if (!snapshot) error(409, '탐험이 종료되었어요. 대시보드에서 다시 출발해 주세요.');
	if (practice || recheck) {
		// The miss being rechecked may be the one that ended the run.
		const player = snapshot.state.player;
		if (!player || player.id !== sessionId || (practice && player.hp !== 0))
			error(409, '탐험 상태가 바뀌었어요. 다시 불러와 주세요.');
	} else assertPlayer(snapshot.state, sessionId);
	return snapshot;
}
export async function beginExploration(user: User): Promise<CombatUpdate> {
	return mutateCombat(user, (state) => {
		assertRecovered(state);
		if (!state.player || state.player.hp <= 0)
			state.player = {
				id: randomUUID(),
				hp: state.armor.maxHp,
				maxHp: state.armor.maxHp,
				healedAt: Date.now(),
				run: createRun()
			};
		return emptyReward();
	});
}
export async function refreshPlayer(user: User, sessionId: string): Promise<CombatUpdate> {
	for (let attempt = 0; attempt < 5; attempt += 1) {
		const { state, original } = await readExploration(user, sessionId);
		const player = assertPlayer(state, sessionId);
		const battle = state.battle ?? createFreshBattle(user.currentLevel);
		const previousHp = player.hp;
		const previousHealedAt = player.healedAt;
		if (player.hp < player.maxHp) recoverPlayer(player);
		if (state.battle && player.hp === previousHp && player.healedAt === previousHealedAt) {
			return combatUpdate(state, battle, emptyReward());
		}

		const revision = state.revision;
		state.battle = battle;
		state.revision += 1;
		const saved = await GameModel.updateOne(
			{ _id: user._id, 'state.revision': revision, lockUntil: { $lte: Date.now() } },
			{ $set: changedGameFields(original, state) }
		);
		if (saved.modifiedCount === 1) return combatUpdate(state, battle, emptyReward());
	}
	error(409, '다른 요청이 진행 중이에요. 잠시 후 다시 시도해 주세요.');
}
export async function hurtPlayer(
	user: User,
	sessionId: string,
	actionId: string,
	level: number,
	loaded?: GameSnapshot
): Promise<CombatUpdate> {
	return mutateCombat(
		user,
		(state, battle) => {
			const reward = { ...emptyReward(), playerDamage: 0 };
			if (battle.claims.some((c) => c.key === `hurt:${sessionId}:${actionId}`)) return reward;
			const player = assertPlayer(state, sessionId);
			const combo = state.comboCount;
			state.comboCount = 0;
			reward.playerDamage = damagePlayer(player, level, battle.boss, state.armor.defense);
			battle.claims.push({
				key: `hurt:${sessionId}:${actionId}`,
				at: Date.now(),
				damage: reward.playerDamage,
				combo
			});
			return reward;
		},
		loaded
	);
}
const MAX_OPENED_CHEST_HISTORY = 20;

function rollChestLoot(state: GameState, chestLevel: number) {
	const stats = monsterStats(chestLevel);
	const baseGold = Math.floor((25 + randomInt(26)) * stats.rewardMultiplier);
	const pool = Math.floor(baseGold * CHEST_COMMON_RESOURCE_BOOST);
	const iron = chestMaterialAmount(pool, 5, randomInt(5));
	const stones = chestMaterialAmount(
		baseGold,
		CHEST_STONE_GOLD_DIVISOR,
		randomInt(CHEST_STONE_GOLD_DIVISOR)
	);
	const silver = chestMaterialAmount(pool, 20, randomInt(20));
	return {
		...emptyReward(),
		gold: applyResourceYield(state, Math.round(pool / 2)),
		iron: applyResourceYield(state, iron),
		stones: applyResourceYield(state, stones),
		silver: applyResourceYield(state, silver)
	};
}

function pruneOpenedChests(opened: Record<string, StudyReward>): void {
	const openedIds = Object.keys(opened);
	for (let i = 0; i < openedIds.length - MAX_OPENED_CHEST_HISTORY; i += 1) {
		delete opened[openedIds[i]];
	}
}

/** Opens the oldest chest, or all of them. `openingId` marks the request, so a retry replays it. */
export async function openChests(
	user: User,
	openingId: string,
	all = false
): Promise<CombatUpdate> {
	return mutateCombat(user, (state, battle) => {
		// Replay the reveal on retries without rolling or paying twice.
		if (Object.hasOwn(battle.opened, openingId)) return battle.opened[openingId];
		if (!battle.chests.length) error(404, '열 수 있는 보물상자가 없어요.');
		const opening = battle.chests.splice(0, all ? battle.chests.length : 1);
		const total = { ...emptyReward(), silver: 0, openedChests: opening.length };
		for (const chest of opening) {
			const loot = rollChestLoot(state, chest.level ?? 10);
			for (const kind of RESOURCE_YIELD_KINDS) total[kind] += loot[kind];
		}
		for (const kind of RESOURCE_YIELD_KINDS) state[kind] += total[kind];
		battle.opened[openingId] = total;
		pruneOpenedChests(battle.opened);
		return total;
	});
}

export async function loadGame(user: User) {
	const snapshot = await readGameState(user);
	let state = snapshot?.state ?? withUpgradeRate(createInitialGameState());
	if (
		!state.battle ||
		(state.player &&
			state.player.hp > 0 &&
			(state.player.healedAt == null ||
				(state.player.hp < state.player.maxHp && Date.now() - state.player.healedAt >= 60000)))
	) {
		const updated = await mutateCombatInternal(user, () => emptyReward(), snapshot);
		state = updated.state;
	}
	return {
		...state,
		hitGold: state.hitGold,
		battle: battleView(state.battle ?? createFreshBattle(user.currentLevel)),
		serverNow: Date.now()
	};
}

export async function loadGameView(user: User) {
	const game = await loadGame(user);
	return {
		...gameProgressView(game),
		player: game.player,
		serverNow: game.serverNow,
		battle: game.battle
	};
}
