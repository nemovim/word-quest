<script lang="ts">
	import Swords from '@lucide/svelte/icons/swords';
	import { onDestroy } from 'svelte';

	import GoogleSignInButton from './GoogleSignInButton.svelte';

	import ChestArt from '$lib/components/ChestArt.svelte';
	import DungeonMonster from '$lib/components/DungeonMonster.svelte';

	let googleBusy = $state(false);
	let timer: ReturnType<typeof setTimeout> | null = null;

	function handleGoogleClick(event: MouseEvent) {
		if (!(event.target instanceof HTMLElement) || !event.target.closest('button')) return;

		if (googleBusy) {
			event.preventDefault();
			event.stopPropagation();
			return;
		}

		googleBusy = true;
		timer = setTimeout(() => {
			googleBusy = false;
			timer = null;
		}, 5000);
	}

	onDestroy(() => {
		if (timer) clearTimeout(timer);
	});
</script>

<svelte:head>
	<title>Word Quest · 단어를 익히고, 던전을 탐험하세요</title>
	<meta
		name="description"
		content="예문으로 단어를 익히고 몬스터를 물리치세요. 보물상자를 모으고 무기를 강화하며 나만의 어휘 모험을 이어가세요."
	/>
</svelte:head>

<div class="welcome">
	<header class="brand">
		<span class="brand-mark"><Swords size={22} strokeWidth={1.6} /></span>
		<strong class="wordmark">wordquest<span aria-hidden="true">.</span></strong>
	</header>

	<section class="game-card entry" aria-labelledby="welcome-title">
		<div class="invitation">
			<h1 id="welcome-title">단어로 떠나는 모험</h1>
			<p class="intro">예문을 풀고 던전을 탐험해요.</p>
			<div class="login">
				<div
					data-busy={googleBusy || undefined}
					aria-busy={googleBusy}
					onclickcapture={handleGoogleClick}
				>
					<GoogleSignInButton />
				</div>
				<p class="login-note" role="status">
					{googleBusy ? '모험을 준비하고 있어요…' : ''}
				</p>
			</div>
		</div>

		<div class="scene" aria-hidden="true">
			<div class="arch">
				<div class="arch-inner"></div>
				<span class="star star-one">✦</span><span class="star star-two">✧</span>
			</div>
			<div class="floor"></div>
			<div class="monster"><DungeonMonster kind="slime" /></div>
			<div class="game-inset word-card">
				<strong>adventure</strong><span>모험</span>
			</div>
			<div class="treasure"><ChestArt /></div>
		</div>
	</section>
</div>

<style>
	.welcome {
		max-width: 60rem;
		margin: 0 auto;
		padding: clamp(1.25rem, 3.5vw, 2.25rem) 0 1.25rem;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 0.65rem;
		margin-bottom: 1.25rem;
	}
	.brand-mark {
		display: grid;
		place-items: center;
		width: 2.4rem;
		height: 2.4rem;
		border: var(--border);
		border-radius: var(--radius-md);
		--corner: squircle;
		background: var(--surface);
		color: var(--primary);
		box-shadow: var(--surface-shadow);
	}
	.entry {
		padding: 0;
		display: grid;
		grid-template-columns: 1.1fr 1fr;
		overflow: hidden;
		background: var(--surface);
	}
	.invitation {
		align-self: center;
		padding: 3rem 0 3rem 2.5rem;
	}
	h1 {
		font-size: clamp(2rem, 3.5vw, 2.8rem);
		line-height: 1.3;
		letter-spacing: -0.055em;
	}
	.intro {
		margin: var(--spacing-3) 0 var(--spacing-6);
		color: var(--text-soft);
		font-size: 0.9rem;
		line-height: 1.6;
	}
	.login {
		position: relative;
		width: fit-content;
		max-width: 100%;
	}
	.login :global(.gsi-material-button) {
		height: 3rem;
		width: 100%;
		min-width: 15rem;
		border-color: var(--line);
		border-radius: 0.65rem;
		padding-inline: 1.25rem;
		box-shadow: 0 2px 8px var(--shadow-soft);
	}
	.login-note {
		position: absolute;
		inset-inline: 0;
		margin: var(--spacing-2) 0 0;
		font-size: var(--text-xs);
		color: var(--text-soft);
		text-align: center;
	}
	[data-busy='true'] {
		cursor: wait;
		opacity: 0.6;
	}
	.scene {
		position: relative;
		min-height: 24rem;
		overflow: hidden;
		background: radial-gradient(
			ellipse at 55% 48%,
			var(--primary-soft) 0,
			var(--surface-soft) 62%,
			var(--surface) 100%
		);
	}
	.arch {
		position: absolute;
		width: 11.8rem;
		height: 16rem;
		top: 3rem;
		left: 50%;
		transform: translateX(-50%);
		border: 1.2rem solid var(--surface-deep);
		border-bottom: 0;
		border-radius: 7rem 7rem 0 0;
		background: oklch(0.36 0.07 var(--brand-hue));
		box-shadow:
			0 0 0 2px var(--line),
			inset 0 0 2rem oklch(0.2 0.05 var(--brand-hue));
	}
	.arch::before,
	.arch::after {
		content: '';
		position: absolute;
		top: 7rem;
		width: 1.65rem;
		height: 0.7rem;
		border: 2px solid var(--line);
		background: var(--surface-deep);
	}
	.arch::before {
		left: -1.4rem;
	}
	.arch::after {
		right: -1.4rem;
	}
	.arch-inner {
		position: absolute;
		inset: 0;
		background: radial-gradient(
			ellipse at 50% 100%,
			color-mix(in oklch, var(--primary) 70%, transparent) 0,
			transparent 65%
		);
	}
	.star {
		position: absolute;
		color: var(--gold);
	}
	.star-one {
		top: 4.5rem;
		left: 1rem;
		font-size: 1.3rem;
	}
	.star-two {
		top: 2.8rem;
		right: 1rem;
		font-size: 0.8rem;
	}
	.floor {
		position: absolute;
		width: 19rem;
		height: 4rem;
		background: var(--primary);
		border-radius: 50%;
		top: 17.2rem;
		left: 50%;
		transform: translateX(-50%);
		opacity: 0.15;
	}
	.monster {
		position: absolute;
		width: 10rem;
		height: 9.2rem;
		top: 10.2rem;
		left: 50%;
		transform: translateX(-40%);
	}
	.word-card {
		position: absolute;
		top: 6.7rem;
		left: var(--spacing-4);
		width: 8.7rem;
		padding: 1rem;
		box-shadow: 0 0.5rem 1rem var(--shadow);
		transform: rotate(-9deg);
		display: grid;
		gap: 0.45rem;
	}
	.word-card strong {
		font-size: 1.15rem;
	}
	.word-card span {
		font-size: 0.65rem;
		color: var(--text-soft);
	}
	.treasure {
		position: absolute;
		top: 16rem;
		right: 1.1rem;
		width: 5.7rem;
		transform: rotate(7deg);
	}
	@media (max-width: 48rem) {
		.invitation {
			padding-left: 1.75rem;
		}
		.word-card {
			left: var(--spacing-2);
			width: 7.4rem;
			padding: 0.8rem;
		}
		.treasure {
			right: 0.5rem;
		}
	}
	@media (max-width: 36rem) {
		.welcome {
			padding-top: 1.25rem;
		}
		.brand {
			margin-bottom: 1rem;
		}
		.entry {
			grid-template-columns: 1fr;
			border-radius: var(--radius-lg);
			--corner: squircle;
		}
		.invitation {
			padding: var(--spacing-8) var(--spacing-4) var(--spacing-6);
			text-align: center;
		}
		h1 {
			font-size: 2.25rem;
		}
		.intro {
			font-size: 0.85rem;
			margin: 1rem 0 1.5rem;
		}
		.login {
			margin: 0 auto;
		}
		.scene {
			min-height: 20rem;
		}
		.arch {
			top: 1rem;
			height: 15rem;
			width: 11rem;
		}
		.floor {
			top: 14.5rem;
		}
		.monster {
			top: 8rem;
			width: 9rem;
			height: 8.3rem;
		}
		.word-card {
			top: 4rem;
			left: calc(50% - 10rem);
			width: 8rem;
		}
		.treasure {
			top: 13rem;
			right: calc(50% - 10rem);
		}
	}
</style>
