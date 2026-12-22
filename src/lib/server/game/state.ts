import { isDeepStrictEqual } from 'node:util';

import mongoose from 'mongoose';

import type {
	ArmorStats,
	BattleView,
	PlayerHealth,
	StudyReward
} from '$lib/shared/types/combat.type';
import type { User } from '$lib/shared/types/user.type';

import {
	BASE_ATTACK,
	BASE_COMBO_RATE,
	baseUpgradeChance,
	COMBO_RATE_CAP,
	monsterLevel,
	monsterStats,
	RESOURCE_YIELD_KINDS,
	type MemoryUpgradeKind,
	type ResourceYieldKind
} from '$lib/shared/utils/game.util';

export type Battle = BattleView & {
	/** Handled requests; a miss also keeps what it cost, in case the answer is accepted later. */
	claims: { key: string; at: number; damage?: number; combo?: number }[];
	opened: Record<string, StudyReward>;
};
export type GameState = {
	baseSuccessRate?: number;
	silver: number;
	hitGold: number;
	incomeUpgrades: number;
	chargeVersion?: number;
	successRate: number;
	chanceUpgrades: number;
	attackUpgrades: number;
	comboUpgrades: number;
	comboRate: number;
	comboCount: number;
	bestCombo?: number;
	rebirthCount: number;
	memoryShards: number;
	baseSuccessUpgrades: number;
	resourceYield: Record<MemoryUpgradeKind, number>;
	resourceYieldUpgrades: Record<MemoryUpgradeKind, number>;
	successfulUpgradeCount: number;
	combatVersion?: number;
	player?: PlayerHealth;
	battle?: Battle;
	revision: number;
	gold: number;
	iron: number;
	stones: number;
	weapon: number;
	attack: number;
	armor: ArmorStats;
	upgradeFailures: number;
	victories: number;
};
export type GameSnapshot = { state: GameState; original: GameState };
export type GameProgressState = Pick<
	GameState,
	| 'revision'
	| 'gold'
	| 'iron'
	| 'stones'
	| 'silver'
	| 'hitGold'
	| 'incomeUpgrades'
	| 'weapon'
	| 'attack'
	| 'comboRate'
	| 'comboCount'
	| 'armor'
	| 'successRate'
	| 'baseSuccessRate'
	| 'attackUpgrades'
	| 'comboUpgrades'
	| 'rebirthCount'
	| 'memoryShards'
	| 'resourceYield'
	| 'resourceYieldUpgrades'
	| 'successfulUpgradeCount'
>;
const schema = new mongoose.Schema({
	_id: { type: String, required: true },
	state: { type: mongoose.Schema.Types.Mixed, required: true },
	lockUntil: { type: Number, default: 0 }
});
export const GameModel = mongoose.models.Game ?? mongoose.model('Game', schema);
const COMBAT_VERSION = 15;
export const DEFAULT_ARMOR: ArmorStats = {
	maxHp: 100,
	maxHpUpgrades: 0,
	killRecovery: 0,
	killRecoveryUpgrades: 0,
	defense: 0,
	defenseUpgrades: 0
};
const DEFAULT_RESOURCE_YIELD = { attack: 0, loot: 0, chance: 0 };
export const createInitialGameState = (): GameState => ({
	combatVersion: COMBAT_VERSION,
	silver: 0,
	hitGold: 1,
	incomeUpgrades: 0,
	chargeVersion: 1,
	successRate: 0,
	chanceUpgrades: 0,
	attackUpgrades: 0,
	comboUpgrades: 0,
	comboRate: BASE_COMBO_RATE,
	comboCount: 0,
	rebirthCount: 0,
	memoryShards: 0,
	baseSuccessUpgrades: 0,
	resourceYield: { ...DEFAULT_RESOURCE_YIELD },
	resourceYieldUpgrades: { ...DEFAULT_RESOURCE_YIELD },
	successfulUpgradeCount: 0,
	revision: 0,
	gold: 0,
	iron: 0,
	stones: 0,
	weapon: 0,
	attack: BASE_ATTACK,
	armor: { ...DEFAULT_ARMOR },
	upgradeFailures: 0,
	victories: 0
});

function nonnegativeInteger(value: unknown): number {
	return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}
function normalizeResourceRecord(
	value: unknown,
	integer = false
): Record<MemoryUpgradeKind, number> {
	return {
		attack: normalizeResourceAmount(value, 'attack', integer),
		loot: normalizeResourceAmount(value, 'loot', integer),
		chance: normalizeResourceAmount(value, 'chance', integer)
	};
}
function normalizeResourceAmount(
	value: unknown,
	kind: MemoryUpgradeKind | ResourceYieldKind,
	integer: boolean
): number {
	if (!value || typeof value !== 'object') return 0;
	const amount = Reflect.get(value, kind);
	if (typeof amount !== 'number' || !Number.isFinite(amount)) return 0;
	const nonnegativeAmount = Math.max(0, amount);
	return integer ? Math.floor(nonnegativeAmount) : nonnegativeAmount;
}
export function changedGameFields(original: GameState, state: GameState): Record<string, unknown> {
	const changed: Record<string, unknown> = {};
	function addChanges(
		prefix: string,
		before: Record<string, unknown>,
		after: Record<string, unknown>
	) {
		for (const [key, value] of Object.entries(after)) {
			if (!isDeepStrictEqual(before[key], value)) changed[prefix + key] = value;
		}
	}
	const { battle, ...fields } = state;
	addChanges('state.', original, fields);
	if (battle && original.battle) addChanges('state.battle.', original.battle, battle);
	else if (battle) changed['state.battle'] = battle;
	return changed;
}

function migrateLegacyBattleState(state: GameState): void {
	if ((state.combatVersion ?? 0) < 2) {
		const battle = state.battle;
		if (battle) {
			battle.level = monsterLevel(battle.level ?? 1);
			battle.chests = battle.chests.map((chest) => ({
				...chest,
				level: monsterLevel(chest.level ?? 1)
			}));
		}
		state.combatVersion = 2;
	}
	if ((state.combatVersion ?? 0) < 3) {
		const battle = state.battle;
		if (battle) {
			battle.maxHp = Math.floor(battle.maxHp * 1.5);
			battle.hp = Math.min(battle.maxHp, Math.floor(battle.hp * 1.5));
		}
		state.combatVersion = 3;
	}
	if ((state.combatVersion ?? 0) < 4) {
		const battle = state.battle;
		if (battle?.boss) {
			battle.maxHp *= 2;
			battle.hp *= 2;
		}
		state.combatVersion = 4;
	}
	if ((state.combatVersion ?? 0) < COMBAT_VERSION) {
		const battle = state.battle;
		if (battle) {
			const maxHp = monsterStats(battle.level ?? 10, battle.boss).maxHp;
			battle.hp = Math.min(maxHp, Math.ceil((battle.hp / battle.maxHp) * maxHp));
			battle.maxHp = maxHp;
		}
		state.combatVersion = COMBAT_VERSION;
	}
}

function normalizeGameState(state: GameState): GameState {
	const hasUpgradeCounters = Number.isSafeInteger(state.attackUpgrades);
	const historicalWeaponUpgrades =
		nonnegativeInteger(hasUpgradeCounters ? state.attackUpgrades : state.weapon) +
		(hasUpgradeCounters
			? nonnegativeInteger(state.incomeUpgrades) +
				nonnegativeInteger(state.comboUpgrades) +
				nonnegativeInteger((state as GameState & { criticalUpgrades?: number }).criticalUpgrades)
			: 0);
	const successfulUpgradeCount = Number.isSafeInteger(state.successfulUpgradeCount)
		? nonnegativeInteger(state.successfulUpgradeCount)
		: historicalWeaponUpgrades +
			nonnegativeInteger(state.armor?.maxHpUpgrades) +
			nonnegativeInteger(state.armor?.killRecoveryUpgrades) +
			nonnegativeInteger(state.armor?.defenseUpgrades);
	const removedBaseUpgrades = Math.min(90, nonnegativeInteger(state.baseSuccessUpgrades));
	// Upgrades that no longer exist: base success and one yield per resource. Refund their shards.
	const refundedShards = [
		removedBaseUpgrades,
		...RESOURCE_YIELD_KINDS.map((kind) =>
			normalizeResourceAmount(state.resourceYieldUpgrades, kind, true)
		)
	].reduce((sum, level) => sum + (level * (level + 1)) / 2, 0);
	const normalizedState: GameState = {
		...state,
		silver: state.silver ?? 0,
		hitGold: state.hitGold ?? 1,
		incomeUpgrades: state.incomeUpgrades ?? 0,
		chargeVersion: 1,
		successRate: state.chargeVersion === 1 ? (state.successRate ?? 0) : 0,
		chanceUpgrades: state.chargeVersion === 1 ? (state.chanceUpgrades ?? 0) : 0,
		attackUpgrades: state.attackUpgrades ?? state.weapon,
		comboUpgrades: state.comboUpgrades ?? 0,
		comboRate: Math.min(COMBO_RATE_CAP, Math.max(BASE_COMBO_RATE, state.comboRate ?? 0)),
		comboCount: Math.min(Number.MAX_SAFE_INTEGER, nonnegativeInteger(state.comboCount)),
		rebirthCount: nonnegativeInteger(state.rebirthCount),
		memoryShards: nonnegativeInteger(state.memoryShards) + refundedShards,
		baseSuccessUpgrades: 0,
		resourceYield: normalizeResourceRecord(state.resourceYield),
		resourceYieldUpgrades: normalizeResourceRecord(state.resourceYieldUpgrades, true),
		successfulUpgradeCount,
		iron: state.iron ?? 0,
		upgradeFailures: state.upgradeFailures ?? 0,
		attack: state.attack ?? BASE_ATTACK + state.weapon * 3,
		armor: { ...DEFAULT_ARMOR, ...state.armor }
	};
	return withUpgradeRate(normalizedState);
}

export async function readGameState(user: User): Promise<GameSnapshot | null> {
	const document = await GameModel.findById(user._id, {
		'state.expedition': 0,
		'state.journey': 0
	}).lean<{
		state: GameState;
	}>();
	if (!document) return null;
	const state = document.state;
	const original = structuredClone(state);
	migrateLegacyBattleState(state);
	return { original, state: normalizeGameState(state) };
}

export function withUpgradeRate(state: GameState): GameState {
	const base = baseUpgradeChance(state.resourceYield.chance);
	return {
		...state,
		baseSuccessRate: base,
		successRate: Math.min(100, base + Math.max(0, state.successRate - (state.baseSuccessRate ?? 0)))
	};
}

export function gameProgressView(state: GameProgressState) {
	return {
		revision: state.revision,
		gold: state.gold,
		iron: state.iron,
		stones: state.stones,
		silver: state.silver,
		hitGold: state.hitGold,
		incomeUpgrades: state.incomeUpgrades,
		weapon: state.weapon,
		attack: state.attack,
		comboRate: state.comboRate,
		comboCount: state.comboCount,
		armor: state.armor,
		successRate: state.successRate,
		baseSuccessRate: state.baseSuccessRate,
		attackUpgrades: state.attackUpgrades,
		comboUpgrades: state.comboUpgrades,
		rebirthCount: state.rebirthCount,
		memoryShards: state.memoryShards,
		resourceYield: state.resourceYield,
		resourceYieldUpgrades: state.resourceYieldUpgrades,
		successfulUpgradeCount: state.successfulUpgradeCount
	};
}
