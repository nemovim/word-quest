<script lang="ts">
	import Target from '@lucide/svelte/icons/target';

	import QuizSession from './_components/QuizSession.svelte';

	import { enhance } from '$app/forms';
	import { LEARNING_GOALS, LEARNING_GOAL_GROUPS } from '$lib/shared/types/learning-goal.type';
	import { submitWithBusy } from '$lib/shared/utils/form.util';

	let { data, form } = $props();
	let savingGoal = $state(false);
	let open = $state(false);
	let menu = $state<HTMLDetailsElement>();

	function setSaving(busy: boolean) {
		savingGoal = busy;
		if (!busy && !form?.message) open = false;
	}
</script>

<svelte:window
	onclick={(event) => {
		if (!menu?.contains(event.target as Node)) open = false;
	}}
	onkeydown={(event) => {
		if (event.key === 'Escape') open = false;
	}}
/>

<svelte:head><title>던전 · Word Quest</title></svelte:head>

{#snippet chip(goal: string, label: string)}
	<button
		class="chip"
		name="learningGoal"
		value={goal}
		aria-pressed={data.learningGoal === goal}
		disabled={savingGoal}>{label}</button
	>
{/snippet}

<!-- Foreign → Korean study is hidden for now; `?direction=target_to_ko` still opens it. -->
<details class="disclosure goal" bind:this={menu} bind:open>
	<summary>
		<Target size={15} aria-hidden="true" />학습 목표
		<span class="game-pill soft">{LEARNING_GOALS[data.learningGoal]}</span>
	</summary>
	<form
		class="game-card"
		method="post"
		action="?/learningGoal"
		aria-busy={savingGoal}
		use:enhance={submitWithBusy(setSaving, { reset: false })}
	>
		{@render chip('all', LEARNING_GOALS.all)}
		{#each Object.entries(LEARNING_GOAL_GROUPS) as [name, goals] (name)}
			<div class="goals" role="group" aria-label={name}>
				<small>{name}</small>
				{#each Object.entries(goals) as [goal, label] (goal)}
					{@render chip(goal, label)}
				{/each}
			</div>
		{/each}
		<p class="caption">새 단어에만 적용돼요. 맞는 단어가 모자라면 일반 단어가 나와요.</p>
		{#if form?.message}<p class="notice danger" role="alert">{form.message}</p>{/if}
	</form>
</details>

{#key data.learningGoal + data.directionMode}
	<QuizSession pageData={data} game={data.game} />
{/key}

<style>
	.goal {
		position: relative;
		width: fit-content;
		margin-bottom: var(--spacing-2);
	}

	/* Floats over the quiz, so opening it does not push the question down. */
	form {
		position: absolute;
		z-index: 5;
		top: 100%;
		left: 0;
		display: grid;
		justify-items: start;
		gap: var(--spacing-1);
		width: max-content;
		max-width: calc(100vw - 2 * var(--spacing-4));
		padding: var(--spacing-3);
	}

	.goals {
		display: flex;
		flex-wrap: wrap;
	}

	.goals small {
		width: 100%;
		padding: 0 var(--spacing-3);
		color: var(--text-soft);
		font-size: var(--text-xs);
	}

	.chip {
		min-height: 32px;
		border: 0;
		border-radius: var(--radius-pill);
		padding: 0 var(--spacing-3);
		background: none;
		font-size: var(--text-xs);
		font-weight: var(--weight-bold);
		white-space: nowrap;
	}

	.chip:not(:disabled):hover {
		background: var(--surface-deep);
	}

	.chip[aria-pressed='true'] {
		background: var(--primary-soft);
		color: var(--primary-strong);
	}
</style>
