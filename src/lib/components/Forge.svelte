<script lang="ts">
	import Coins from '@lucide/svelte/icons/coins';
	import Hammer from '@lucide/svelte/icons/hammer';
	import Heart from '@lucide/svelte/icons/heart';
	import HeartPulse from '@lucide/svelte/icons/heart-pulse';
	import Shield from '@lucide/svelte/icons/shield';
	import Sword from '@lucide/svelte/icons/sword';
	import Target from '@lucide/svelte/icons/target';
	import Zap from '@lucide/svelte/icons/zap';
	import { onDestroy } from 'svelte';

	import ForgeReveal from './ForgeReveal.svelte';
	import ResourceBadge from './ResourceBadge.svelte';
	import ResourceIcon from './ResourceIcon.svelte';
	import ResourceStrip from './ResourceStrip.svelte';

	import type { ArmorStats } from '$lib/shared/types/combat.type';
	import type { GameEffect } from '$lib/shared/types/game-effect.type';
	import type { SubmitFunction } from '@sveltejs/kit';

	import { enhance } from '$app/forms';
	import {
		COMBO_RATE_CAP,
		COMBAT_PERCENT_CAP,
		RESOURCE_YIELD_KINDS,
		RESOURCE_YIELD_NAMES,
		RESOURCE_YIELD_UPGRADE_COST,
		UPGRADE_GAINS,
		availableUpgradeLimit,
		rebirthCost,
		rebirthUpgradeTarget,
		upgradeChance,
		upgradeCost,
		vocabularyUpgradeLimit,
		type ResourceYieldKind,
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
	const UPGRADE_DISPLAY: Record<
		UpgradeKind,
		{ name: string; resource: ResourceYieldKind; unit: string; cap?: number }
	> = {
		chance: { name: '성공률', resource: 'gold', unit: '%', cap: 100 },
		attack: { name: '공격력', resource: 'iron', unit: '' },
		combo: { name: '연계', resource: 'stones', unit: '%', cap: COMBO_RATE_CAP },
		income: { name: '골드 수입', resource: 'silver', unit: '골드 / 명중' },
		maxHp: { name: '최대 체력', resource: 'iron', unit: 'HP' },
		killRecovery: { name: '처치 회복', resource: 'silver', unit: 'HP / 처치' },
		defense: { name: '방어력', resource: 'stones', unit: '%', cap: COMBAT_PERCENT_CAP }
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
		resourceYield: Record<ResourceYieldKind, number>;
		resourceYieldUpgrades: Record<ResourceYieldKind, number>;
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
	let pending = $state<'upgrade' | 'charge' | 'memory' | 'rebirth' | null>(null);
	const busy = $derived(pending !== null);
	let phase = $state<'idle' | 'charging' | 'success' | 'failure' | 'error'>('idle');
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
	const cost = $derived(upgradeCost(level, selected, rate));
	const chargeCost = $derived(upgradeCost(levels.chance, 'chance', rate).gold);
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
	const rebirthLacksResources = $derived(
		currentGame.gold < nextRebirthCost.gold ||
			currentGame.iron < nextRebirthCost.iron ||
			(currentGame.silver ?? 0) < nextRebirthCost.silver ||
			currentGame.stones < nextRebirthCost.stones
	);
	function resourceCost(kind: ResourceYieldKind) {
		return RESOURCE_YIELD_UPGRADE_COST(currentGame.resourceYieldUpgrades[kind]);
	}
	let pendingResource = $state<string | null>(null);
	const enhanceMeta: SubmitFunction = ({ cancel, formData }) => {
		if (busy || phase !== 'idle') {
			cancel();
			return;
		}
		const action = formData.get('action');
		if (action !== 'memory-upgrade' && action !== 'rebirth') {
			cancel();
			return;
		}
		pendingResource = formData.get('resource')?.toString() ?? null;
		pending = action === 'rebirth' ? 'rebirth' : 'memory';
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
	const cap = $derived(selectedUpgrade.cap ?? Infinity);
	const uncharged = $derived(chance === 0);
	const capped = $derived(values[selected] >= cap);
	const lacking = $derived(
		currentGame.iron < cost.iron ||
			currentGame.stones < cost.stones ||
			(currentGame.silver ?? 0) < cost.silver
	);
	const sections = ['장비 강화', '기억의 파편', '환생'] as const;
	let showMessage = $state(true);
	let section = $state<(typeof sections)[number]>('장비 강화');
	const material = $derived(selectedUpgrade.resource);
	const balance = $derived((currentGame[material] ?? 0) - cost[material]);
	const weaponKinds = ['attack', 'income', 'combo'] as const;
	const armorKinds = ['maxHp', 'killRecovery', 'defense'] as const;
	const isArmor = $derived(armorKinds.some((kind) => kind === selected));
	function gainUnit(kind: UpgradeKind) {
		const { unit } = UPGRADE_DISPLAY[kind];
		return unit === '%' ? '%p' : unit;
	}
	function formatValue(kind: UpgradeKind, value: number) {
		return kind === 'combo' || kind === 'defense' ? value.toFixed(1) : String(value);
	}
	function gainRange(kind: UpgradeKind) {
		const { min, max, scale } = UPGRADE_GAINS[kind];
		const room = (UPGRADE_DISPLAY[kind].cap ?? Infinity) - values[kind];
		const lower = formatValue(kind, Math.min(min / scale, room));
		const upper = formatValue(kind, Math.min(max / scale, room));
		return `+${lower === upper ? lower : `${lower}~${upper}`}${gainUnit(kind)}`;
	}
	const locked = $derived(busy || phase !== 'idle');
	const blocked = $derived(locked || lacking || capped || uncharged || upgradeLimitReached);
	const chargeBlocked = $derived(locked || rate >= 100 || currentGame.gold < chargeCost);

	const upgrade: SubmitFunction = ({ cancel, formData }) => {
		const isCharge = formData.get('kind') === 'chance';
		if (isCharge ? chargeBlocked : blocked) {
			cancel();
			return;
		}
		const kind = isCharge ? 'chance' : selected;
		const before = values[kind];
		pending = isCharge ? 'charge' : 'upgrade';
		requestError = '';
		let shown = Promise.resolve();
		if (!isCharge) {
			outcome = null;
			forgingLevel = level;
			phase = 'charging';
			shown = new Promise<void>((resolve) => {
				finishWait = resolve;
				timer = setTimeout(
					resolve,
					window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1800
				);
			});
		}
		return async ({ update, result }) => {
			try {
				await shown;
				if (!alive) return;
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
	level={phase === 'charging' ? forgingLevel : level}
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
	{#if section === '장비 강화'}
		<ResourceStrip wallet={currentGame} />
		<div class="spread">
			<h2>모험가의 검 +{currentGame.weapon}</h2>
			<span class="game-pill"
				>강화 {currentGame.successfulUpgradeCount} / {maxSuccessfulUpgrades}</span
			>
		</div>
		{#snippet upgradeOptions(kinds: readonly Exclude<UpgradeKind, 'chance'>[], label: string)}
			<div class="stats upgrade-options" role="group" aria-label={label}>
				{#each kinds as kind (kind)}{@const Icon = statIcons[kind]}
					<button
						type="button"
						class="button secondary stat"
						aria-label={UPGRADE_DISPLAY[kind].name +
							' ' +
							formatValue(kind, values[kind]) +
							UPGRADE_DISPLAY[kind].unit +
							', 재료 ' +
							RESOURCE_YIELD_NAMES[UPGRADE_DISPLAY[kind].resource]}
						aria-pressed={selected === kind}
						disabled={locked}
						onclick={() => (selected = kind)}
					>
						<span class="option-name"
							><Icon size={15} aria-hidden="true" />{UPGRADE_DISPLAY[kind].name}</span
						>
						<span class="option-value"
							><strong
								>{formatValue(kind, values[kind])}{UPGRADE_DISPLAY[kind].unit === '%'
									? '%'
									: ''}</strong
							>
							<span title={RESOURCE_YIELD_NAMES[UPGRADE_DISPLAY[kind].resource]}
								><ResourceIcon kind={UPGRADE_DISPLAY[kind].resource} /></span
							></span
						>
					</button>
				{/each}
			</div>
		{/snippet}
		{@render upgradeOptions(weaponKinds, '무기 강화 항목')}
		<h2>방어구</h2>
		{@render upgradeOptions(armorKinds, '방어구 강화 항목')}
		<form class="game-inset charge" method="POST" use:enhance={upgrade}>
			<input type="hidden" name="kind" value="chance" />
			<input type="hidden" name="action" value="upgrade" />
			<input type="hidden" name="revision" value={currentGame.revision} />
			<div class="stack">
				<div class="spread">
					<span class="option-name"><Target size={15} aria-hidden="true" />성공률</span>
					<strong>{rate}%</strong>
				</div>
				<div class="game-bar" aria-hidden="true">
					<span class="game-bar-fill" style={`width:${rate}%;--bar-color:var(--success)`}></span>
				</div>
			</div>
			<button
				class="button secondary"
				disabled={chargeBlocked}
				aria-label={`성공률 ${gainRange('chance')} 충전 · 골드 ${chargeCost}개`}
			>
				{pending === 'charge' ? '충전 중…' : rate >= 100 ? '최대' : '충전'}
				{#if rate < 100}
					<ResourceBadge
						kind="gold"
						amount={chargeCost}
						mode="cost"
						lacking={currentGame.gold < chargeCost}
					/>
				{/if}
			</button>
		</form>
		<form class="stack" method="POST" use:enhance={upgrade}>
			<input type="hidden" name="kind" value={selected} />
			<input type="hidden" name="action" value="upgrade" />
			<input type="hidden" name="revision" value={currentGame.revision} />
			<button class="button upgrade" disabled={blocked} aria-busy={pending === 'upgrade'}>
				<span class="upgrade-title"
					><Hammer size={16} aria-hidden="true" />{pending === 'upgrade'
						? '강화 중…'
						: upgradeLimitReached
							? '강화 한도 도달'
							: capped
								? '최대치 도달'
								: `${selectedUpgrade.name} 강화`}{#if !capped && !upgradeLimitReached && !busy}
						<small>{gainRange(selected)}</small>{/if}</span
				>
				{#if !capped && !upgradeLimitReached}<ResourceBadge
						kind={material}
						amount={cost[material]}
						mode="cost"
						{lacking}
					/>{/if}
			</button>
			{#if upgradeLimitReached}
				<small class="short">성공 강화 한도에 도달했어요. 환생하거나 어휘 레벨을 올려 주세요.</small
				>
			{:else if uncharged}
				<small class="short">골드로 성공률을 먼저 충전해 주세요.</small>
			{:else if lacking && !capped}
				<small class="short"
					>{RESOURCE_YIELD_NAMES[material]} {Math.abs(balance).toLocaleString()}개 부족</small
				>
			{/if}
		</form>

		<details class="disclosure caption">
			<summary>강화 안내</summary>
			<p>무기 공격력에는 몬스터 레벨 보정이 더해져요. 환생 후에도 보정은 유지돼요.</p>
			<p>
				기본 성공률은 {base}%예요. 골드로 +4~12%p씩 충전한 성공률은 무기와 방어구가 함께 써요.
				연계율은 2연속 정답부터 연속 횟수 × 연계율만큼 추가 피해를 주고(보너스 최소 1), 오답이나
				넘기기로 연계가 끊겨요. 연계율은 최대 {COMBO_RATE_CAP}%이며 연속 정답에 따라 추가 피해가
				증가해요. 방어력은 오답과 패스 피해를 줄여요.
			</p>
			<p>
				재료는 시도할 때 소모돼요. 실패해도 능력치는 유지되며 성공률은 변하지 않아요. 강화에
				성공하면 공통 성공률은 기본 {base}%로 돌아가요. 골드 비용은 현재 확률과 검 강화 단계가
				높을수록 증가해요.
			</p>
		</details>{:else if section === '기억의 파편'}<section
			class="stack"
			aria-labelledby="memory-title"
		>
			<div class="spread">
				<h2 id="memory-title">자원 획득량 강화</h2>
				<ResourceBadge kind="shards" amount={currentGame.memoryShards} />
			</div>
			<p class="caption">
				몬스터 처치와 보물상자 자원 획득량이 강화할 때마다 0.5~1.5%p씩 영구적으로 올라요.
			</p>
			<div class="memory-options">
				{#each RESOURCE_YIELD_KINDS as resource (resource)}
					<form class="game-inset" method="POST" use:enhance={enhanceMeta}>
						<input type="hidden" name="action" value="memory-upgrade" />
						<input type="hidden" name="resource" value={resource} />
						<input type="hidden" name="revision" value={currentGame.revision} />
						<div class="spread">
							<strong class="option-name"
								><ResourceIcon kind={resource} />{RESOURCE_YIELD_NAMES[resource]}</strong
							>
							<span class="game-pill">{currentGame.resourceYield[resource].toFixed(1)}%</span>
						</div>
						<button
							class="button upgrade"
							aria-label={RESOURCE_YIELD_NAMES[resource] +
								' 강화 · 파편 ' +
								resourceCost(resource) +
								'개'}
							disabled={busy ||
								phase !== 'idle' ||
								currentGame.memoryShards < resourceCost(resource)}
						>
							{pending === 'memory' && pendingResource === resource
								? '강화 중…'
								: '강화'}<ResourceBadge
								kind="shards"
								amount={resourceCost(resource)}
								mode="cost"
							/></button
						>
					</form>
				{/each}
			</div>
		</section>
	{:else}<section class="stack" aria-labelledby="rebirth-title">
			<div class="spread">
				<h2 id="rebirth-title">{currentGame.rebirthCount + 1}회차 환생</h2>
				<span class="game-pill">강화 {currentGame.successfulUpgradeCount} / {rebirthTarget}</span>
			</div>
			<div class="game-bar" aria-hidden="true">
				<span class="game-bar-fill" style={`width:${rebirthPercent}%`}></span>
			</div>
			<p class="caption">
				환생하면 자원·장비 강화·상자·탐험 진행을 초기화하고, 기본 능력치와 영구 강화는 유지해요.
				기본 성공률은 환생할 때마다 최대 100%까지 1%p 올라요.
			</p>
			<p class="caption"><b>보유 / 필요</b></p>
			<ResourceStrip wallet={currentGame} required={nextRebirthCost} />
			<form
				method="POST"
				use:enhance={enhanceMeta}
				onsubmit={(event) => {
					if (
						!window.confirm(
							'환생하면 자원과 장비 강화, 보물상자, 탐험 진행이 초기화돼요. 환생할까요?'
						)
					)
						event.preventDefault();
				}}
			>
				<input type="hidden" name="action" value="rebirth" />
				<input type="hidden" name="revision" value={currentGame.revision} />
				<button
					class="button upgrade"
					disabled={busy ||
						phase !== 'idle' ||
						!hasRequiredVocabularyLevel ||
						currentGame.successfulUpgradeCount < rebirthTarget ||
						rebirthLacksResources}
				>
					<span class="upgrade-title">{pending === 'rebirth' ? '환생 중…' : '환생하기'}</span>
					<ResourceBadge kind="shards" amount={currentGame.rebirthCount + 1} mode="gain" />
				</button>
			</form>
			{#if !hasRequiredVocabularyLevel}
				<small class="short">
					현재 최대 {maxSuccessfulUpgrades}회까지 강화할 수 있어요. 어휘 레벨 {requiredVocabularyLevel}
					이상부터 다음 환생이 가능해요.
				</small>
			{:else if currentGame.successfulUpgradeCount < rebirthTarget}
				<small class="short">성공 강화 {rebirthTarget}회가 되면 환생할 수 있어요.</small>
			{:else if rebirthLacksResources}
				<small class="short">환생 재료가 부족해요.</small>
			{/if}
		</section>
	{/if}
	{#if showMessage && form?.message}<p class="notice" role="status">{form.message}</p>{/if}
	{#if requestError}<p class="notice danger" role="alert">{requestError}</p>{/if}
</section>

<style>
	.forge {
		--stack-gap: var(--spacing-3);
	}

	.memory-options {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--spacing-2);
	}

	.memory-options form {
		display: grid;
		gap: var(--spacing-2);
		padding: var(--spacing-3);
	}

	.upgrade-options .stat {
		flex-direction: column;
		align-items: stretch;
		gap: var(--spacing-1);
		width: 100%;
		min-width: 0;
		padding: var(--spacing-2);
	}

	.option-name,
	.option-value,
	.upgrade-title {
		display: flex;
		align-items: center;
		gap: 0.3rem;
	}

	.option-name {
		font-size: var(--text-sm);
		font-weight: var(--weight-bold);
	}

	.option-value {
		justify-content: space-between;
	}

	.option-value strong {
		font-size: var(--text-xl);
		line-height: 1.1;
		font-variant-numeric: tabular-nums;
	}

	.charge {
		--stack-gap: var(--spacing-1);
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--spacing-3);
		padding: var(--spacing-3);
	}

	.upgrade {
		justify-content: space-between;
		flex-wrap: wrap;
		width: 100%;
		padding-inline: var(--spacing-3);
	}

	.upgrade-title small {
		font-weight: 500;
	}

	.short {
		color: var(--danger-strong);
		font-size: var(--text-xs);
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

		.option-name {
			font-size: var(--text-xs);
			gap: 0.2rem;
		}
	}
</style>
