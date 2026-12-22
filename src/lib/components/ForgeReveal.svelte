<script lang="ts">
	import Shield from '@lucide/svelte/icons/shield';

	import RevealDialog from './RevealDialog.svelte';

	let {
		label,
		isArmor,
		baseChance = 10,
		phase,
		level,
		outcome,
		chance,
		roll,
		onSkip,
		onDismiss
	}: {
		baseChance?: number;
		label: string;
		isArmor: boolean;
		phase: 'idle' | 'charging' | 'rolling' | 'success' | 'failure' | 'error';
		level: number;
		outcome: { gain: string } | null;
		chance: number;
		roll: { chance: number; landing: number };
		onSkip: () => void;
		onDismiss: () => void;
	} = $props();
	const waiting = $derived(phase === 'charging' || phase === 'rolling');
</script>

<RevealDialog open={phase !== 'idle'} locked={waiting} label="강화 결과" {onDismiss}>
	<div
		class="effects"
		class:waiting
		class:rolling={phase === 'rolling'}
		class:success={phase === 'success'}
		class:failure={phase === 'failure' || phase === 'error'}
	>
		<div class="shade" aria-hidden="true"></div>
		{#if phase === 'success'}<div class="flash" aria-hidden="true"></div>{/if}
		<div class="aura" aria-hidden="true"></div>
		<div class="orbit" aria-hidden="true"></div>
		<div class="particles" aria-hidden="true">
			{#each Array.from({ length: 20 }) as _, i (i)}<i
					style={`--angle:${i * 18}deg;--delay:${(i % 5) * 90}ms`}
				></i>{/each}
		</div>
		<div class="sword" aria-hidden="true">
			{#if isArmor}
				<Shield class="armor-icon" size="100%" strokeWidth={1.3} />
			{:else}
				<svg viewBox="0 0 100 100" fill="none"
					><path
						d="M47 65 42 30 50 9 58 30 53 65Z"
						fill="#fff9e9"
						stroke="#a7783c"
						stroke-width="2"
					/><path d="M50 15v49" stroke="#e4c891" stroke-width="2" /><path
						d="m31 62 19-5 19 5-3 8-16-4-16 4Z"
						fill="#efc36e"
						stroke="#a7783c"
						stroke-width="2"
					/><path d="M45 68h10v18H45z" fill="#9d673b" stroke="#704b30" stroke-width="2" /><path
						d="m42 87 8-5 8 5-8 7Z"
						fill="#efc36e"
						stroke="#a7783c"
						stroke-width="2"
					/></svg
				>
			{/if}
		</div>
		{#if phase !== 'error'}
			<div class="gauge" style:--chance={`${roll.chance}%`} style:--landing={`${roll.landing}%`}>
				<div class="spread">
					<b>성공 {roll.chance}%</b>{#if roll.chance < 100}<span>실패</span>{/if}
				</div>
				<div class="track"><span class="zone"></span><i class="needle"></i></div>
			</div>
		{/if}
		<div class="copy" aria-live="polite" aria-atomic="true">
			<span class="level">{label} 강화 · +{level}</span>
			<h2>
				{waiting
					? '과연…!'
					: phase === 'success'
						? '강화 성공!'
						: phase === 'failure'
							? '아직, 한 번의 기회가 더'
							: '결과를 확인하지 못했어요'}
			</h2>
			{#if phase === 'success' && outcome}<div class="gains">
					<span>{label} <b>{outcome.gain}</b></span>
				</div>
				<p>다음 강화는 기본 성공률 {baseChance}%부터 시작해요.</p>
			{:else if phase === 'failure'}<p>능력치 유지 · 성공 확률 <b>{chance}%</b></p>
			{:else if phase === 'error'}<p>화면으로 돌아가 저장된 결과를 확인해 주세요.</p>{/if}
		</div>
		{#if waiting}
			<button type="button" class="text-button" onclick={onSkip}>바로 결과 보기</button>
		{:else}
			<button type="button" class="button return" onclick={onDismiss}
				>{phase === 'success' ? '좋아, 더 강해졌어!' : '돌아가기'}</button
			>
		{/if}
	</div>
</RevealDialog>

<style>
	/* Carries the animation state; the shared stage lays the children out. */
	.effects {
		display: contents;
	}
	.sword {
		width: clamp(140px, 27vh, 260px);
		height: clamp(140px, 27vh, 260px);
		z-index: 1;
		filter: drop-shadow(0 0 18px #e3b36660);
	}
	.sword :global(.armor-icon) {
		color: #9d673b;
	}
	svg {
		width: 100%;
		height: 100%;
		transform: rotate(18deg);
	}
	.aura {
		position: absolute;
		z-index: -1;
		top: 37%;
		left: 50%;
		width: min(80vw, 550px);
		aspect-ratio: 1;
		border-radius: 50%;
		background: radial-gradient(circle, #f9d88a70, #e3af4c15 55%, transparent 70%);
		transform: translate(-50%, -50%);
	}
	.orbit {
		position: absolute;
		top: 37%;
		left: 50%;
		width: min(60vw, 330px);
		aspect-ratio: 1;
		border: 1px solid #f5cd7960;
		outline: 1px solid #f5cd7925;
		outline-offset: 18px;
		border-radius: 50%;
		transform: translate(-50%, -50%);
	}
	/* Dims the edges while the outcome is open. */
	.shade {
		position: fixed;
		inset: 0;
		z-index: -2;
		background: radial-gradient(circle at 50% 40%, transparent 20%, var(--primary-strong));
		opacity: 0;
		transition: opacity 0.2s;
		pointer-events: none;
	}
	.rolling .shade {
		opacity: 0.55;
		transition: opacity 1.7s ease-in;
	}
	.flash {
		position: fixed;
		inset: 0;
		z-index: 2;
		background: var(--surface);
		pointer-events: none;
		animation: flash 0.45s ease-out both;
	}
	.gauge {
		z-index: 1;
		display: grid;
		gap: var(--spacing-1);
		width: min(100%, 24rem);
		border: var(--border);
		border-radius: var(--radius-md);
		--corner: squircle;
		padding: var(--spacing-2) var(--spacing-4) var(--spacing-4);
		background: var(--surface);
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
	}
	.gauge b {
		color: var(--success-strong);
	}
	.gauge span {
		color: var(--text-soft);
	}
	.track {
		position: relative;
		height: 1.1rem;
		border-radius: var(--radius-pill);
		background: var(--surface-deep);
	}
	.zone {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background: var(--success);
		clip-path: inset(0 calc(100% - var(--chance)) 0 0);
	}
	.needle {
		position: absolute;
		top: -0.35rem;
		left: var(--landing);
		width: 0.5rem;
		height: 1.8rem;
		border: 2px solid var(--surface);
		border-radius: var(--radius-pill);
		background: var(--text);
		translate: -50% 0;
	}
	.copy {
		position: relative;
		text-align: center;
		z-index: 1;
		max-width: 34rem;
		/* Room for the result, so nothing jumps when the needle stops. */
		min-height: 14.5rem;
	}
	.level {
		display: inline-block;
		margin-top: 0.6rem;
		color: var(--primary-strong);
		font-size: 2.4rem;
		font-weight: var(--weight-heavy);
		line-height: 1.3;
	}
	h2 {
		font-size: clamp(1.3rem, 4vw, 2rem);
		margin: 0.55rem 0;
		text-wrap: balance;
	}
	p {
		color: var(--text-soft);
	}
	.gains {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 1rem 2rem;
		margin: 1rem 0;
	}
	.gains span {
		display: grid;
		gap: 0.4rem;
		font-size: 0.95rem;
		animation: gain 0.55s 0.15s both;
	}
	.gains span:nth-child(2) {
		animation-delay: 0.45s;
	}
	.gains b {
		color: var(--primary-strong);
		font-size: 2rem;
		font-weight: var(--weight-heavy);
	}
	.return {
		z-index: 1;
		animation: gain 0.4s 0.6s both;
	}
	.particles {
		position: absolute;
		pointer-events: none;
		top: 37%;
		left: 50%;
	}
	.particles i {
		position: absolute;
		width: 5px;
		height: 9px;
		border-radius: 50%;
		background: #ffdc83;
		opacity: 0;
	}
	.waiting .particles i {
		animation: gather 0.9s var(--delay) infinite;
	}
	.rolling .sword {
		animation: tremble 1.7s linear both;
	}
	/* Two quick sweeps, then a crawl from the left: will it cross out of the green? */
	.rolling .needle {
		animation: sweep 1.7s both;
	}
	.waiting:not(.rolling) .needle {
		left: 0;
	}
	.rolling .aura {
		animation: charge 1.7s ease-in both;
	}
	.rolling .orbit {
		animation: ring 1.7s ease-in both;
	}
	.success .sword {
		animation: strike 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) both;
	}
	.success .aura {
		animation: bloom 0.8s ease-out both;
	}
	.success .orbit {
		animation: shock 0.8s ease-out both;
	}
	.success .particles i {
		animation: burst 0.9s var(--delay) both;
	}
	.failure .sword {
		animation: fizzle 0.7s both;
	}
	.failure .orbit,
	.failure .aura {
		opacity: 0.2;
		transition: opacity 0.7s;
	}
	@keyframes gather {
		from {
			opacity: 0;
			transform: rotate(var(--angle)) translateY(-250px);
		}
		30% {
			opacity: 0.9;
		}
		to {
			opacity: 0;
			transform: rotate(var(--angle)) translateY(-35px);
		}
	}
	@keyframes sweep {
		0% {
			left: 0;
			animation-timing-function: ease-in-out;
		}
		22% {
			left: 100%;
			animation-timing-function: ease-in-out;
		}
		44% {
			left: 0;
			animation-timing-function: cubic-bezier(0.12, 0.75, 0.25, 1);
		}
		100% {
			left: var(--landing);
		}
	}
	/* The shaking grows until the needle stops. */
	@keyframes tremble {
		0% {
			transform: none;
		}
		4.4% {
			transform: translate(-1px, 0px) scale(1);
		}
		8.8% {
			transform: translate(1.3px, -0.6px) scale(1.006);
		}
		13.2% {
			transform: translate(-1.6px, -1.1px) scale(1.012);
		}
		17.6% {
			transform: translate(2px, -1.7px) scale(1.018);
		}
		22% {
			transform: translate(-2.3px, -2.2px) scale(1.024);
		}
		26.4% {
			transform: translate(2.6px, -2.8px) scale(1.03);
		}
		30.8% {
			transform: translate(-2.9px, -3.3px) scale(1.036);
		}
		35.2% {
			transform: translate(3.2px, -3.9px) scale(1.042);
		}
		39.6% {
			transform: translate(-3.6px, -4.4px) scale(1.048);
		}
		44% {
			transform: translate(3.9px, -5px) scale(1.054);
		}
		48.4% {
			transform: translate(-4.2px, -5.5px) scale(1.06);
		}
		52.8% {
			transform: translate(4.5px, -6.1px) scale(1.066);
		}
		57.2% {
			transform: translate(-4.8px, -6.6px) scale(1.072);
		}
		61.6% {
			transform: translate(5.2px, -7.2px) scale(1.078);
		}
		66% {
			transform: translate(-5.5px, -7.7px) scale(1.084);
		}
		70.4% {
			transform: translate(5.8px, -8.3px) scale(1.09);
		}
		74.8% {
			transform: translate(-6.1px, -8.8px) scale(1.096);
		}
		79.2% {
			transform: translate(6.4px, -9.4px) scale(1.102);
		}
		83.6% {
			transform: translate(-6.8px, -9.9px) scale(1.108);
		}
		88% {
			transform: translate(7.1px, -10.5px) scale(1.114);
		}
		92.4% {
			transform: translate(-7.4px, -11px) scale(1.12);
		}
		96.8% {
			transform: translate(7.7px, -11.6px) scale(1.126);
		}
		100% {
			transform: translateY(-12px) scale(1.14);
			filter: drop-shadow(0 0 32px #ffdf8d);
		}
	}
	@keyframes flash {
		from {
			opacity: 0.95;
		}
		to {
			opacity: 0;
		}
	}
	@keyframes charge {
		to {
			transform: translate(-50%, -50%) scale(1.3);
			opacity: 1;
		}
	}
	@keyframes ring {
		from {
			transform: translate(-50%, -50%) scale(1.3);
			opacity: 0.2;
		}
		to {
			transform: translate(-50%, -50%) scale(0.6);
			opacity: 1;
		}
	}
	@keyframes strike {
		0% {
			transform: scale(1.08) translateY(-12px);
		}
		30% {
			transform: scale(1.3);
			filter: drop-shadow(0 0 40px #ffe0a0);
		}
		65% {
			transform: scale(0.97);
		}
		to {
			transform: scale(1);
		}
	}
	@keyframes bloom {
		from {
			transform: translate(-50%, -50%) scale(0.5);
			opacity: 1;
		}
		to {
			transform: translate(-50%, -50%) scale(1.7);
			opacity: 0.7;
		}
	}
	@keyframes shock {
		from {
			transform: translate(-50%, -50%) scale(0.5);
			opacity: 1;
		}
		to {
			transform: translate(-50%, -50%) scale(2.3);
			opacity: 0;
		}
	}
	@keyframes burst {
		from {
			opacity: 1;
			transform: rotate(var(--angle)) translateY(-20px);
		}
		to {
			opacity: 0;
			transform: rotate(var(--angle)) translateY(-280px) rotate(90deg);
		}
	}
	@keyframes fizzle {
		25% {
			transform: rotate(-8deg);
		}
		50% {
			transform: rotate(6deg);
		}
		to {
			transform: translateY(8px);
			filter: saturate(0.4);
		}
	}
	@keyframes gain {
		from {
			opacity: 0;
			transform: translateY(14px) scale(0.9);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		*,
		*::before,
		*::after {
			animation: none !important;
			transition: none !important;
		}
		.particles,
		.flash {
			display: none;
		}
	}
</style>
