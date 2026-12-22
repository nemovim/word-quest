export type StudyReward = {
	silver?: number;
	gold: number;
	iron: number;
	stones: number;
	damage: number;
	combo?: number;
	comboBonus?: number;
	/** A due review answered on the first try: double damage. */
	weakPoint?: boolean;
	/** The answer was first marked wrong, and its cost has been given back. */
	refunded?: boolean;
	playerCritical?: boolean;
	chest?: boolean;
	/** How many chests this reward came from. */
	openedChests?: number;
	clear: 'dungeon' | 'boss' | null;
};

export type Chest = { id: string; boss: boolean; level?: number };
export type MonsterKind = 'slime' | 'mushroom' | 'bat' | 'golem' | 'guardian';
export type BattleView = {
	kind?: MonsterKind;
	level?: number;
	hp: number;
	maxHp: number;
	kills: number;
	boss: boolean;
	chests: Chest[];
};
/** What happened between setting out and exhaustion, shown when the run ends. */
export type RunSummary = {
	correct: number;
	kills: number;
	bosses: number;
	/** Correct answers to words seen before; missing on runs saved before it was counted. */
	reviews?: number;
	bestCombo: number;
	isRecord: boolean;
};
export type PlayerHealth = {
	id: string;
	hp: number;
	maxHp: number;
	recoverAt?: number;
	healedAt?: number;
	run?: RunSummary;
};
export type ArmorStats = {
	maxHp: number;
	maxHpUpgrades: number;
	killRecovery: number;
	killRecoveryUpgrades: number;
	defense: number;
	defenseUpgrades: number;
};
export type CombatUpdate = {
	hitGold?: number;
	comboCount?: number;
	player?: PlayerHealth;
	revision: number;
	reward: StudyReward & { healing?: number; playerDamage?: number; playerHealing?: number };
	battle: BattleView;
	wallet: { gold: number; iron: number; stones: number; silver?: number };
};
