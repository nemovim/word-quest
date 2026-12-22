<script lang="ts">
	import { onDestroy, tick } from 'svelte';

	import ChestArt from './ChestArt.svelte';
	import ResourceIcon from './ResourceIcon.svelte';
	import RevealDialog from './RevealDialog.svelte';

	import type { BattleView, CombatUpdate, StudyReward } from '$lib/shared/types/combat.type';

	import { resolve } from '$app/paths';
	import { RESOURCE_YIELD_KINDS, RESOURCE_YIELD_NAMES } from '$lib/shared/utils/game.util';

	/** `wide` is the full-width button used away from battle; it also leads on to the forge. */
	let {
		battle,
		wide = false,
		onUpdate
	}: {
		battle: BattleView;
		wide?: boolean;
		onUpdate: (result: CombatUpdate) => void;
	} = $props();
	let trigger = $state<HTMLButtonElement>();
	let mainButton = $state<HTMLButtonElement>();
	let phase = $state<'idle' | 'charging' | 'reveal' | 'error'>('idle');
	let loot = $state<StudyReward | null>(null);
	const rewards = $derived(
		RESOURCE_YIELD_KINDS.map((kind) => ({ kind, amount: loot?.[kind] ?? 0 })).filter(
			(item) => item.amount > 0
		)
	);
	let count = $state(0);
	let openAll = false;
	const remaining = $derived(battle.chests.length);
	/** Kept until the opening is confirmed, so a retry replays it instead of paying twice. */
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
	async function open(all = false) {
		if (phase === 'charging') return;
		// The next chest in a row opens faster than the first.
		const wait = phase === 'reveal' ? 400 : 850;
		if (!openingId) {
			openAll = all;
			count = all ? battle.chests.length : 1;
		}
		const id = (openingId ??= crypto.randomUUID());
		phase = 'charging';
		loot = null;
		message = '';
		try {
			const request = fetch('/api/game/chest', {
				method: 'POST',
				signal: AbortSignal.timeout(15000),
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ id, all: openAll })
			}).then(async (response) => {
				if (!response.ok) throw new Error('상자를 열지 못했어요. 다시 눌러 주세요.');
				return (await response.json()) as CombatUpdate;
			});
			const minimumWait = new Promise<void>((resolve) => {
				finishWait = resolve;
				timer = setTimeout(
					resolve,
					window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : wait
				);
			});
			const [result] = await Promise.all([request, minimumWait]);
			if (!alive) return;
			loot = result.reward;
			count = result.reward.openedChests ?? count;
			phase = 'reveal';
			onUpdate(result);
			openingId = null;
			await tick();
			mainButton?.focus({ preventScroll: true });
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
		class:wide
		type="button"
		bind:this={trigger}
		onclick={() => open()}
		aria-label={`보물상자 열기 (${battle.chests.length}개)`}
	>
		<span class="chest-art" aria-hidden="true"><ChestArt stacked={battle.chests.length > 1} /></span
		>
		{#if wide}<span>보물상자 열기</span>{/if}
		<b>{battle.chests.length}</b>
	</button>
{/if}
<RevealDialog
	open={phase !== 'idle'}
	locked={phase === 'charging'}
	label="보물상자 개봉"
	onDismiss={dismiss}
>
	<div class="effects" class:charging={phase === 'charging'} class:revealed={phase === 'reveal'}>
		<div class="copy" role="status">
			<h2>
				{phase === 'charging'
					? '보물상자를 여는 중…'
					: message
						? '상자를 열지 못했어요'
						: '보물 획득!'}
			</h2>
			{#if message}<p>{message}</p>
			{:else if phase === 'reveal' && remaining}<p>남은 상자 {remaining}개</p>
			{:else if count > 1}<p>보물상자 {count}개</p>{/if}
		</div>
		<div class="chest" aria-hidden="true">
			<div class="rays"></div>
			<div class="art"><ChestArt open={phase === 'reveal'} /></div>
			{#if phase === 'reveal'}
				{#each Array.from({ length: 12 }) as _, i (i)}<i
						style={`--angle:${i * 30 + 15}deg;--delay:${(i % 3) * 50}ms`}
					></i>{/each}
			{/if}
		</div>
		<div class="result">
			{#if phase === 'reveal'}
				<div class="loot">
					{#each rewards as { kind, amount }, i (kind)}
						<div class="game-card" style:animation-delay={i * 90 + 150 + 'ms'}>
							<ResourceIcon {kind} /><b>+{amount.toLocaleString()}</b><small
								>{RESOURCE_YIELD_NAMES[kind]}</small
							>
						</div>
					{/each}
				</div>
			{/if}
			{#if phase === 'reveal' || phase === 'error'}
				<div class="actions">
					{#if message}
						<button bind:this={mainButton} type="button" class="button main" onclick={() => open()}
							>다시 시도</button
						>
						<button type="button" class="button secondary" onclick={dismiss}>닫기</button>
					{:else if remaining}
						<button bind:this={mainButton} type="button" class="button main" onclick={() => open()}
							>다음 상자 열기</button
						>
						{#if remaining > 1}<button
								type="button"
								class="button secondary"
								onclick={() => open(true)}>모두 열기</button
							>{/if}
					{:else}
						<button bind:this={mainButton} type="button" class="button main" onclick={dismiss}
							>확인</button
						>
						{#if wide}<a class="button secondary" href={resolve('/forge')}>대장간 가기</a>{/if}
					{/if}
				</div>
				{#if remaining && !message}<button type="button" class="text-button" onclick={dismiss}
						>나중에 열기</button
					>{/if}
			{/if}
		</div>
	</div>
</RevealDialog>

<style>
	.stash {
		flex: none;
		min-width: 44px;
		padding: var(--spacing-1) var(--spacing-2);
		gap: var(--spacing-1);
	}

	.stash.wide {
		width: 100%;
	}

	.chest-art {
		width: 1.85rem;
		animation: nudge 3.5s ease-in-out infinite;
	}

	.wide b {
		border-radius: var(--radius-pill);
		padding: 0 0.6em;
		background: var(--surface);
	}

	b {
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
	}

	/* Carries the animation state; the shared stage lays the children out. */
	.effects {
		display: contents;
	}

	.copy {
		display: grid;
		gap: var(--spacing-1);
		min-height: 4rem;
		text-align: center;
	}

	h2 {
		font-size: var(--text-3xl);
	}

	.copy p {
		color: var(--text-soft);
	}

	.chest {
		position: relative;
		display: grid;
		place-items: center;
		width: min(13rem, 55vw, 34vh);
	}

	.art {
		width: 100%;
		filter: drop-shadow(0 10px 8px var(--shadow));
	}

	/* A soft glow with light rays that fade out before the edge. */
	.rays {
		position: absolute;
		z-index: -1;
		width: 260%;
		aspect-ratio: 1;
		border-radius: 50%;
		background:
			radial-gradient(var(--surface) 15%, transparent 45%),
			repeating-conic-gradient(var(--gold) 0deg 12deg, transparent 12deg 30deg);
		mask: radial-gradient(#000 20%, transparent 68%);
		opacity: 0;
		pointer-events: none;
	}

	.charging .art {
		animation: rattle 0.12s 0.2s infinite alternate;
	}

	.charging .rays {
		opacity: 0.35;
		animation: gather 0.85s ease-in both;
	}

	.revealed .art {
		animation: pop 0.45s cubic-bezier(0.2, 1.4, 0.4, 1) both;
	}

	.revealed .rays {
		opacity: 0.45;
		animation: shine 24s linear infinite;
	}

	.chest i {
		position: absolute;
		width: 0.6rem;
		height: 0.6rem;
		border-radius: 50%;
		background: var(--gold);
		opacity: 0;
		pointer-events: none;
		animation: burst 0.9s var(--delay) ease-out;
	}

	/* Keeps its height while empty so the chest does not jump when it opens. */
	.result {
		display: grid;
		align-content: start;
		gap: var(--spacing-5);
		width: min(100%, 26rem);
		min-height: 16rem;
	}

	.loot {
		display: grid;
		grid-auto-columns: minmax(0, 1fr);
		grid-auto-flow: column;
		gap: var(--spacing-2);
	}

	.loot > div {
		display: grid;
		justify-items: center;
		padding: var(--spacing-3) var(--spacing-1);
		font-size: 1.6rem;
		animation: rise 0.4s ease-out backwards;
	}

	.loot b {
		font-size: var(--text-xl);
		font-variant-numeric: tabular-nums;
	}

	.loot small {
		color: var(--text-soft);
	}

	.actions > .button {
		flex: 1;
	}

	.text-button {
		justify-self: center;
	}

	@keyframes nudge {
		0%,
		88%,
		100% {
			rotate: 0deg;
		}
		91%,
		97% {
			rotate: -8deg;
		}
		94% {
			rotate: 8deg;
		}
	}

	@keyframes rattle {
		from {
			rotate: -4deg;
		}
		to {
			rotate: 4deg;
		}
	}

	@keyframes gather {
		from {
			scale: 1.3;
			opacity: 0;
		}
	}

	@keyframes pop {
		from {
			scale: 0.8;
		}
	}

	@keyframes shine {
		to {
			rotate: 360deg;
		}
	}

	@keyframes rise {
		from {
			opacity: 0;
			translate: 0 -2rem;
			scale: 0.6;
		}
	}

	@keyframes burst {
		from {
			opacity: 1;
			transform: rotate(var(--angle)) translateY(-3rem);
		}
		to {
			opacity: 0;
			transform: rotate(var(--angle)) translateY(-11rem) scale(0.4);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		* {
			animation: none !important;
		}
	}

	@media (max-height: 420px) {
		.copy {
			min-height: 0;
		}

		.result {
			gap: var(--spacing-3);
			min-height: 0;
		}
	}
</style>
