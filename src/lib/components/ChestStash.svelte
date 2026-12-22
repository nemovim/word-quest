<script lang="ts">
	import { onDestroy, tick } from 'svelte';

	import ChestArt from './ChestArt.svelte';
	import ResourceIcon from './ResourceIcon.svelte';
	import RevealDialog from './RevealDialog.svelte';

	import type { BattleView, CombatUpdate, StudyReward } from '$lib/shared/types/combat.type';
	let { battle, onUpdate }: { battle: BattleView; onUpdate: (result: CombatUpdate) => void } =
		$props();
	let trigger = $state<HTMLButtonElement>();
	let closeButton = $state<HTMLButtonElement>();
	let phase = $state<'idle' | 'charging' | 'reveal' | 'error'>('idle');
	let loot = $state<StudyReward | null>(null);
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
	let openingId = $state<string | null>(null);
	let message = $state('');
	let alive = true;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let finishWait: (() => void) | undefined;

	onDestroy(() => {
		alive = false;
		clearTimeout(timer);
		finishWait?.();
	});
	async function open() {
		if (phase === 'charging') return;
		const id = openingId ?? battle.chests[0]?.id;
		if (!id) return;
		openingId = id;
		phase = 'charging';
		loot = null;
		message = '';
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
					window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 850
				);
			});
			const [result] = await Promise.all([request, wait]);
			if (!alive) return;
			loot = result.reward;
			phase = 'reveal';
			onUpdate(result);
			openingId = null;
			await tick();
			closeButton?.focus({ preventScroll: true });
		} catch (error) {
			if (!alive) return;
			phase = 'error';
			message = error instanceof Error ? error.message : '다시 시도해 주세요.';
		}
	}

	async function dismiss() {
		phase = 'idle';
		loot = null;
		message = '';
		await tick();
		trigger?.focus({ preventScroll: true });
	}
</script>

{#if battle.chests.length || openingId}
	<button
		class="button reward stash"
		type="button"
		bind:this={trigger}
		onclick={open}
		aria-label={`보물상자 열기 (${battle.chests.length}개)`}
	>
		<span class="chest-art" aria-hidden="true"><ChestArt stacked={battle.chests.length > 1} /></span
		>
		<b>{battle.chests.length}</b>
	</button>
{/if}
<RevealDialog
	open={phase !== 'idle'}
	locked={phase === 'charging'}
	label="보물상자 개봉"
	rare={!!loot?.stones}
	onDismiss={dismiss}
>
	<div class="effects" class:charging={phase === 'charging'} class:revealed={phase === 'reveal'}>
		<div class="rays" aria-hidden="true"></div>
		<div class="chest" aria-hidden="true">
			<span class="lid"></span><span class="box"></span><span class="lock"></span>
		</div>
		{#if phase === 'charging'}
			<strong class="treasure-title" role="status">보물상자를 여는 중…</strong>
		{:else}
			{#if message}<p class="notice danger" role="alert">{message}</p>
			{:else}
				<div class="burst" aria-hidden="true">
					{#each Array.from({ length: 12 }) as _, i (i)}<i
							style={`--angle:${i * 30}deg;--delay:${(i % 3) * 40}ms`}
						></i>{/each}
				</div>

				<strong class="treasure-title">{loot?.stones ? '희귀 보물 발견!' : '보물 획득!'}</strong>
				<div class="loot" role="status">
					{#each rewards as item, i (item.key)}
						<span class:gem={item.key === 'stones'} style:animation-delay={i * 80 + 'ms'}
							><ResourceIcon kind={item.key} /><small>{item.name}</small><b>+{item.amount}</b></span
						>
					{/each}
				</div>
			{/if}
			<div class="actions">
				<button
					bind:this={closeButton}
					class="button"
					class:secondary={!!message || !!battle.chests.length}
					type="button"
					onclick={dismiss}>닫기</button
				>
				{#if message || battle.chests.length}
					<button type="button" class="button" onclick={open}
						>{message ? '다시 시도' : `다음 상자 열기 · ${battle.chests.length}개 남음`}</button
					>
				{/if}
			</div>
		{/if}
	</div>
</RevealDialog>

<style>
	.stash {
		flex: none;
		min-width: 44px;
		padding: var(--spacing-1) var(--spacing-2);
		gap: var(--spacing-1);
	}

	.chest-art {
		width: 1.85rem;
	}

	b {
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
	}
	/* Carries the animation state; the shared stage lays the children out. */
	.effects {
		display: contents;
	}

	.treasure-title {
		z-index: 1;
		font-size: clamp(1.25rem, 4vw, 2rem);
		text-align: center;
	}

	.chest {
		position: relative;
		width: 100px;
		height: 90px;
		margin: 40px 0 48px;
		border: 0;
		background: transparent;
		scale: 1.8;
		filter: drop-shadow(0 8px 5px #71512330);
		transition: transform 0.2s;
	}

	.box {
		position: absolute;
		bottom: 5px;
		left: 8px;
		width: 84px;
		height: 47px;
		border: 5px solid #e6b957;
		border-radius: 4px 4px 10px 10px;
		background: repeating-linear-gradient(0deg, #8d522f 0 13px, #734326 13px 16px);
	}

	.lid {
		position: absolute;
		z-index: 2;
		top: 15px;
		left: 8px;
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
		top: 38px;
		left: 40px;
		width: 14px;
		height: 19px;
		border: 3px solid #c89033;
		border-radius: 4px;
		background: #ffdb75;
	}

	.charging .chest {
		animation:
			rattle 0.12s 0.35s infinite alternate,
			levitate 0.85s ease-in-out both;
	}

	.charging .lock {
		box-shadow: 0 0 20px #fff6aa;
	}

	.revealed .chest {
		animation: chest-impact 0.6s both;
	}

	.revealed .lid {
		animation: lid-open 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) both;
	}

	.revealed .lock {
		opacity: 0;
	}

	.rays {
		position: absolute;
		z-index: -1;
		top: 40%;
		left: 50%;
		width: min(110vw, 800px);
		height: min(110vw, 800px);
		border-radius: 50%;
		background: repeating-conic-gradient(#eac47880 0deg 10deg, transparent 10deg 30deg);
		opacity: 0;
		translate: -50% -50%;
		pointer-events: none;
	}

	.charging .rays {
		opacity: 0.5;
		animation: light-gather 0.85s ease-in both;
	}

	.revealed .rays {
		opacity: 1;
		animation: shine 14s linear infinite;
	}

	.loot {
		z-index: 1;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: clamp(0.5rem, 3vw, 1.3rem);
	}

	.loot > span {
		display: grid;
		justify-items: center;
		min-width: clamp(78px, 20vw, 120px);
		padding: var(--spacing-4) var(--spacing-3);
		border: var(--border);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--surface-shadow);
		font-size: 1.3rem;
		animation: loot-pop 0.65s backwards;
	}

	.loot b {
		font-size: 1.6rem;
	}

	.loot .gem {
		border-color: var(--gold);
		box-shadow: 0 0 18px var(--gold);
	}

	.burst {
		position: absolute;
		top: 37%;
		left: 50%;
		pointer-events: none;
	}

	.burst i {
		position: absolute;
		width: 9px;
		height: 14px;
		border-radius: 2px;
		background: var(--gold);
		animation: burst 1.2s var(--delay) both;
	}

	@keyframes rattle {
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
	}

	@keyframes burst {
		from {
			opacity: 1;
			transform: rotate(var(--angle)) translateY(-40px);
		}
		to {
			opacity: 0;
			transform: rotate(var(--angle)) translateY(-320px) rotate(120deg);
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

	.actions {
		z-index: 1;
		justify-content: center;
	}
	@media (max-height: 640px), (max-width: 420px) {
		.chest {
			scale: 1.15;
			margin: 24px 0;
		}
		.loot {
			gap: 0.4rem;
		}
		.loot > span {
			min-width: 4.3rem;
			padding: 0.55rem 0.3rem;
			font-size: 1.4rem;
		}
		.loot b {
			font-size: 1rem;
		}
		.loot small {
			font-size: 0.8rem;
		}
	}
	@media (max-height: 420px) {
		.chest {
			scale: 0.72;
			margin: 0;
		}
	}
</style>
