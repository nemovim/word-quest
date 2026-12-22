<script lang="ts">
	import Coins from '@lucide/svelte/icons/coins';
	import Heart from '@lucide/svelte/icons/heart';
	import HeartPulse from '@lucide/svelte/icons/heart-pulse';
	import Package from '@lucide/svelte/icons/package';
	import Shield from '@lucide/svelte/icons/shield';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import Sword from '@lucide/svelte/icons/sword';
	import Target from '@lucide/svelte/icons/target';
	import Zap from '@lucide/svelte/icons/zap';
	import { onDestroy } from 'svelte';

	import ForgeReveal from './ForgeReveal.svelte';
	import ResourceBadge from './ResourceBadge.svelte';
	import ResourceStrip from './ResourceStrip.svelte';
	import UpgradeRow from './UpgradeRow.svelte';

	import type { ArmorStats } from '$lib/shared/types/combat.type';
	import type { GameEffect } from '$lib/shared/types/game-effect.type';
	import type { SubmitFunction } from '@sveltejs/kit';

	import {
		COMBO_RATE_CAP,
		COMBAT_PERCENT_CAP,
		MEMORY_UPGRADE_GAINS,
		MEMORY_UPGRADE_KINDS,
		MEMORY_UPGRADE_NAMES,
		UPGRADE_GAINS,
		availableUpgradeLimit,
		memoryUpgradeCost,
		rebirthCost,
		rebirthShards,
		rebirthUpgradeTarget,
		upgradeChance,
		upgradeCost,
		vocabularyUpgradeLimit,
		type MemoryUpgradeKind,
		type UpgradeKind
	} from '$lib/shared/utils/game.util';
	const statIcons = {
		attack: Sword,
		income: Coins,
		combo: Zap,
		maxHp: Heart,
		killRecovery: HeartPulse,
		defense: Shield,
		chance: Target
	};
	const memoryIcons = { attack: Sword, loot: Package, chance: Target };
	const UPGRADE_DISPLAY: Record<UpgradeKind, { name: string; unit: string; cap?: number }> = {
		chance: { name: '성공률', unit: '%', cap: 100 },
		attack: { name: '공격력', unit: '' },
		combo: { name: '연계', unit: '%', cap: COMBO_RATE_CAP },
		income: { name: '명중 골드', unit: '' },
		maxHp: { name: '최대 체력', unit: 'HP' },
		killRecovery: { name: '처치 회복', unit: 'HP / 처치' },
		defense: { name: '방어력', unit: '%', cap: COMBAT_PERCENT_CAP }
	};
	type ForgeGame = {
		revision: number;
		gold: number;
		iron: number;
		stones: number;
		silver?: number;
		hitGold?: number;
		incomeUpgrades?: number;
		weapon: number;
		attack: number;
		comboRate: number;
		comboCount?: number;
		armor: ArmorStats;
		successRate?: number;
		baseSuccessRate?: number;
		attackUpgrades?: number;
		comboUpgrades?: number;
		rebirthCount: number;
		memoryShards: number;
		resourceYield: Record<MemoryUpgradeKind, number>;
		resourceYieldUpgrades: Record<MemoryUpgradeKind, number>;
		successfulUpgradeCount: number;
	};
	let {
		game,
		currentLevel,
		form,
		onMaxHpChange
	}: {
		game: ForgeGame;
		currentLevel: number;
		form: { message?: string; game?: ForgeGame; effect?: GameEffect } | null;
		onMaxHpChange?: (maxHp: number, revision: number) => void;
	} = $props();
	let savedGame = $state<ForgeGame>();
	const currentGame = $derived(savedGame && savedGame.revision > game.revision ? savedGame : game);
	let selected = $state<Exclude<UpgradeKind, 'chance'>>('attack');
	/** The upgrade being saved, such as `attack`, `chance`, `memory-loot` or `rebirth`. */
	let pending = $state<string | null>(null);
	const busy = $derived(pending !== null);
	let phase = $state<'idle' | 'charging' | 'rolling' | 'success' | 'failure' | 'error'>('idle');
	/** The success chance of the attempt on screen, and where its needle stops (0–100). */
	let roll = $state({ chance: 0, landing: 0 });
	const GATHER_MS = 350;
	const ROLL_MS = 1900;
	let requestError = $state('');
	let forgingLevel = $state(0);
	let alive = true;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let finishWait: (() => void) | undefined;
	onDestroy(() => {
		alive = false;
		clearTimeout(timer);
		finishWait?.();
	});
	let outcome = $state<{ success: boolean; gain: string } | null>(null);
	const base = $derived(currentGame.baseSuccessRate ?? 0);
	const rate = $derived(currentGame.successRate ?? base);
	const levels = $derived({
		chance: currentGame.successRate ?? currentGame.baseSuccessRate ?? 0,
		attack: currentGame.attackUpgrades ?? currentGame.weapon,
		income: currentGame.incomeUpgrades ?? 0,
		combo: currentGame.comboUpgrades ?? 0,
		maxHp: currentGame.armor.maxHpUpgrades,
		killRecovery: currentGame.armor.killRecoveryUpgrades,
		defense: currentGame.armor.defenseUpgrades
	});
	const level = $derived(levels[selected]);
	const wallet = $derived({ ...currentGame, shards: currentGame.memoryShards });
	const chance = $derived(upgradeChance(rate, selected));
	const rebirthTarget = $derived(rebirthUpgradeTarget(currentGame.rebirthCount));
	const rebirthPercent = $derived(
		rebirthTarget > 0
			? Math.max(0, Math.min(100, (currentGame.successfulUpgradeCount / rebirthTarget) * 100))
			: 100
	);
	const maxSuccessfulUpgrades = $derived(
		availableUpgradeLimit(currentLevel, currentGame.rebirthCount)
	);
	const hasRequiredVocabularyLevel = $derived(
		vocabularyUpgradeLimit(currentLevel) >= rebirthTarget
	);
	const requiredVocabularyLevel = $derived((rebirthTarget / 10).toFixed(1));
	const upgradeLimitReached = $derived(currentGame.successfulUpgradeCount >= maxSuccessfulUpgrades);
	const nextRebirthCost = $derived(rebirthCost(currentGame.rebirthCount + 1));
	const canRebirth = $derived(
		hasRequiredVocabularyLevel && currentGame.successfulUpgradeCount >= rebirthTarget
	);
	const shardGain = ({ min, max }: { min: number; max: number }) => `+${min}~${max}%p`;
	function shardCost(kind: MemoryUpgradeKind) {
		return memoryUpgradeCost(currentGame.resourceYieldUpgrades[kind]);
	}
	const enhanceMeta: SubmitFunction = ({ cancel, formData }) => {
		if (busy || phase !== 'idle') {
			cancel();
			return;
		}
		const isRebirth = formData.get('action') === 'rebirth';
		if (
			isRebirth &&
			!window.confirm('환생하면 자원과 장비 강화, 보물상자, 탐험 진행이 초기화돼요. 환생할까요?')
		) {
			cancel();
			return;
		}
		pending = isRebirth ? 'rebirth' : `memory-${formData.get('resource')}`;
		requestError = '';
		return async ({ update, result }) => {
			try {
				await update({ invalidateAll: false });
				showMessage = true;
				if (!alive) return;
				if (result.type === 'success' && form?.game) {
					savedGame = form.game;
					onMaxHpChange?.(savedGame.armor.maxHp, savedGame.revision);
				}
			} catch {
				if (alive) requestError = '요청 결과를 확인하지 못했어요. 진행 상황을 확인해 주세요.';
			} finally {
				pending = null;
			}
		};
	};
	const values = $derived({
		chance: currentGame.successRate ?? currentGame.baseSuccessRate ?? 0,
		attack: currentGame.attack,
		income: currentGame.hitGold ?? 1,
		combo: currentGame.comboRate,
		maxHp: currentGame.armor.maxHp,
		killRecovery: currentGame.armor.killRecovery,
		defense: currentGame.armor.defense
	});
	const selectedUpgrade = $derived(UPGRADE_DISPLAY[selected]);
	const isCapped = (kind: UpgradeKind) => values[kind] >= (UPGRADE_DISPLAY[kind].cap ?? Infinity);
	const sections = ['장비 강화', '기억의 파편', '환생'] as const;
	let showMessage = $state(true);
	let section = $state<(typeof sections)[number]>('장비 강화');
	const weaponKinds = ['attack', 'income', 'combo'] as const;
	// Hidden for now: armor only delays exhaustion. The server and saved armor stats still work.
	const showArmor = false;
	const armorKinds = ['maxHp', 'killRecovery', 'defense'] as const;
	const isArmor = $derived(armorKinds.some((kind) => kind === selected));
	function gainUnit(kind: UpgradeKind) {
		const { unit } = UPGRADE_DISPLAY[kind];
		return unit === '%' ? '%p' : unit;
	}
	function formatValue(kind: UpgradeKind, value: number) {
		return UPGRADE_GAINS[kind].scale > 1 ? value.toFixed(1) : String(value);
	}
	function gainRange(kind: UpgradeKind) {
		const { min, max, scale } = UPGRADE_GAINS[kind];
		const room = (UPGRADE_DISPLAY[kind].cap ?? Infinity) - values[kind];
		const lower = formatValue(kind, Math.min(min / scale, room));
		const upper = formatValue(kind, Math.min(max / scale, room));
		return `+${lower === upper ? lower : `${lower}~${upper}`}${gainUnit(kind)}`;
	}
	const locked = $derived(busy || phase !== 'idle');
	const isBlocked = (kind: UpgradeKind) =>
		locked || isCapped(kind) || (kind !== 'chance' && (chance === 0 || upgradeLimitReached));
	const actionLabel = (key: string, label: string, capped = false) =>
		pending === key ? `${label} 중…` : capped ? '최대' : label;
	const memoryUpgradeCount = $derived(
		MEMORY_UPGRADE_KINDS.reduce((sum, kind) => sum + currentGame.resourceYieldUpgrades[kind], 0)
	);
	/** Why the main action of the open section is unavailable, beyond missing resources. */
	const hint = $derived.by(() => {
		if (section === '장비 강화') {
			if (upgradeLimitReached)
				return '성공 강화 한도에 도달했어요. 환생하거나 어휘 레벨을 올려 주세요.';
			return chance === 0 ? '골드로 성공률을 먼저 충전해 주세요.' : '';
		}
		if (section !== '환생' || canRebirth) return '';
		return hasRequiredVocabularyLevel
			? `성공 강화 ${rebirthTarget}회가 되면 환생할 수 있어요.`
			: `어휘 레벨 ${requiredVocabularyLevel}부터 다음 환생이 가능해요. 지금은 ${maxSuccessfulUpgrades}회까지 강화할 수 있어요.`;
	});

	function pause(ms: number) {
		return new Promise<void>((resolve) => {
			finishWait = resolve;
			timer = setTimeout(
				resolve,
				window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms
			);
		});
	}
	const upgrade: SubmitFunction = ({ cancel, formData }) => {
		const kind = formData.get('kind') as UpgradeKind;
		if (isBlocked(kind)) {
			cancel();
			return;
		}
		const isCharge = kind === 'chance';
		const before = values[kind];
		pending = kind;
		requestError = '';
		let shown = Promise.resolve();
		if (!isCharge) {
			outcome = null;
			selected = kind;
			forgingLevel = level;
			roll = { chance, landing: 0 };
			phase = 'charging';
			shown = pause(GATHER_MS);
		}
		return async ({ update, result }) => {
			try {
				await shown;
				if (!alive) return;
				if (!isCharge && result.type === 'success') {
					// The server has decided; the needle stops at a fair random spot on that side.
					const succeeded = result.data?.effect?.kind === 'upgrade-success';
					const spot = 0.03 + Math.random() * 0.94;
					roll.landing = succeeded ? chance * spot : chance + (100 - chance) * spot;
					phase = 'rolling';
					await pause(ROLL_MS);
					if (!alive) return;
				}
				await update({ invalidateAll: false });
				showMessage = true;
				if (!alive) return;
				if (result.type === 'success' && form?.game) {
					savedGame = form.game;
					onMaxHpChange?.(savedGame.armor.maxHp, savedGame.revision);
				}
				if (isCharge) return;
				if (result.type === 'success')
					outcome = {
						success: form?.effect?.kind === 'upgrade-success',
						gain: `+${formatValue(kind, values[kind] - before)}${gainUnit(kind)}`
					};
				phase = outcome ? (outcome.success ? 'success' : 'failure') : 'error';
			} catch {
				if (!alive) return;
				if (isCharge) requestError = '충전 결과를 확인하지 못했어요. 자원을 확인해 주세요.';
				else phase = 'error';
			} finally {
				pending = null;
			}
		};
	};
</script>

<ForgeReveal
	{phase}
	label={selectedUpgrade.name}
	{isArmor}
	level={phase === 'charging' || phase === 'rolling' ? forgingLevel : level}
	{roll}
	onSkip={() => finishWait?.()}
	{outcome}
	{chance}
	baseChance={base}
	onDismiss={() => {
		phase = 'idle';
	}}
/>

<section aria-label="대장간" aria-busy={busy} class="game-card stack forge">
	<div class="segmented" role="group" aria-label="대장간 메뉴">
		{#each sections as name (name)}
			<button
				type="button"
				aria-pressed={section === name}
				disabled={locked}
				onclick={() => {
					if (section !== name) showMessage = false;
					section = name;
					requestError = '';
				}}>{name}</button
			>
		{/each}
	</div>
	<ResourceStrip wallet={currentGame}>
		<ResourceBadge kind="shards" amount={currentGame.memoryShards} />
	</ResourceStrip>

	{#snippet header(title: string, count: string, note: string, progress?: number)}
		<header>
			<div class="spread">
				<h2>{title}</h2>
				<span class="game-pill">{count}</span>
			</div>
			{#if progress !== undefined}
				<div class="game-bar" aria-hidden="true">
					<span class="game-bar-fill" style:width={`${progress}%`}></span>
				</div>
			{/if}
			<p class="caption">{note}</p>
		</header>
	{/snippet}
	{#snippet equipment(kind: UpgradeKind, action = '강화')}
		<UpgradeRow
			icon={statIcons[kind]}
			name={UPGRADE_DISPLAY[kind].name}
			value={formatValue(kind, values[kind]) + UPGRADE_DISPLAY[kind].unit}
			gain={isCapped(kind) ? '' : gainRange(kind)}
			action={actionLabel(kind, action, isCapped(kind))}
			fields={{ action: 'upgrade', kind, revision: currentGame.revision }}
			cost={isCapped(kind) ? {} : upgradeCost(levels[kind], kind, rate)}
			{wallet}
			disabled={isBlocked(kind)}
			submit={upgrade}
		/>
	{/snippet}

	{#if section === '장비 강화'}
		{@render header(
			`모험가의 검 +${currentGame.weapon}`,
			`강화 ${currentGame.successfulUpgradeCount} / ${maxSuccessfulUpgrades}`,
			`재료는 시도할 때마다 써요. 성공하면 성공률이 ${base}%로 돌아가요.`,
			(currentGame.successfulUpgradeCount / Math.max(1, maxSuccessfulUpgrades)) * 100
		)}
		<div class="rows">
			{@render equipment('chance', '충전')}
			{#each weaponKinds as kind (kind)}{@render equipment(kind)}{/each}
			{#if showArmor}
				{#each armorKinds as kind (kind)}{@render equipment(kind)}{/each}
			{/if}
		</div>
	{:else if section === '기억의 파편'}
		{@render header(
			'영구 강화',
			`강화 ${memoryUpgradeCount}`,
			'항상 성공하고, 환생해도 유지돼요. 자원 획득량은 몬스터와 보물상자에 적용돼요.'
		)}
		<div class="rows">
			{#each MEMORY_UPGRADE_KINDS as kind (kind)}
				{@const capped = kind === 'chance' && base >= 100}
				<UpgradeRow
					icon={memoryIcons[kind]}
					name={MEMORY_UPGRADE_NAMES[kind]}
					value={`+${currentGame.resourceYield[kind]}${kind === 'chance' ? '%p' : '%'}`}
					gain={capped ? '' : shardGain(MEMORY_UPGRADE_GAINS[kind])}
					action={actionLabel(`memory-${kind}`, '강화', capped)}
					fields={{ action: 'memory-upgrade', resource: kind, revision: currentGame.revision }}
					cost={capped ? {} : { shards: shardCost(kind) }}
					{wallet}
					disabled={locked || capped}
					submit={enhanceMeta}
				/>
			{/each}
		</div>
	{:else}
		{@render header(
			`${currentGame.rebirthCount + 1}회차 환생`,
			`강화 ${currentGame.successfulUpgradeCount} / ${rebirthTarget}`,
			'자원·장비 강화·상자·탐험 진행이 초기화돼요. 영구 강화와 파편은 유지돼요.',
			rebirthPercent
		)}
		<div class="rows">
			<UpgradeRow
				icon={Sparkles}
				name="기억의 파편"
				value={`${currentGame.memoryShards}개`}
				gain={`+${rebirthShards(currentGame.rebirthCount + 1)}개`}
				action={actionLabel('rebirth', '환생')}
				fields={{ action: 'rebirth', revision: currentGame.revision }}
				cost={nextRebirthCost}
				{wallet}
				disabled={locked || !canRebirth}
				submit={enhanceMeta}
			/>
		</div>
	{/if}
	{#if hint}<p class="notice">{hint}</p>{/if}
	{#if section === '장비 강화'}
		<details class="disclosure caption">
			<summary>강화 안내</summary>
			<p>실패해도 능력치와 성공률은 그대로예요. 충전한 성공률은 모든 강화가 함께 써요.</p>
			<p>
				연계는 2연속 정답부터 연속 횟수 × 연계율만큼 추가 피해를 줘요(최대 {COMBO_RATE_CAP}%).
				오답이나 넘기기로 끊겨요.{#if showArmor}
					방어력은 오답과 넘기기 피해를 줄여요.{/if}
			</p>
			<p>
				전투 공격력에는 몬스터 레벨 보정이 더해져요. 골드 비용은 성공률과 검 강화 단계가 높을수록
				늘어요.
			</p>
		</details>
	{/if}
	{#if showMessage && form?.message}<p class="notice" role="status">{form.message}</p>{/if}
	{#if requestError}<p class="notice danger" role="alert">{requestError}</p>{/if}
</section>

<style>
	.forge {
		--stack-gap: var(--spacing-3);
	}

	header,
	.rows {
		display: grid;
		gap: var(--spacing-2);
	}

	details p {
		margin-top: var(--spacing-2);
	}

	@media (max-width: 30rem) {
		.forge {
			padding: var(--spacing-3);
		}

		.forge > .segmented > button {
			padding-inline: var(--spacing-1);
		}
	}
</style>
