<script lang="ts">
	import QuizSession from './_components/QuizSession.svelte';

	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { LEARNING_GOALS, LEARNING_GOAL_OPTIONS } from '$lib/shared/types/learning-goal.type';
	import { submitWithBusy } from '$lib/shared/utils/form.util';

	let { data, form } = $props();
	let savingGoal = $state(false);
</script>

<svelte:head><title>던전 · Word Quest</title></svelte:head>

<details class="disclosure settings">
	<summary
		>학습 설정 · {data.directionMode === 'ko_to_target' ? '한국어 → 외국어' : '외국어 → 한국어'} · {LEARNING_GOALS[
			data.learningGoal
		]}</summary
	>
	<form method="get" action={resolve('/quiz')} class="segmented">
		<button
			name="direction"
			value="ko_to_target"
			aria-pressed={data.directionMode === 'ko_to_target'}>한국어 → 외국어</button
		>
		<button
			name="direction"
			value="target_to_ko"
			aria-pressed={data.directionMode === 'target_to_ko'}>외국어 → 한국어</button
		>
	</form>
	<form
		method="post"
		action={`?/learningGoal&direction=${data.directionMode}`}
		use:enhance={submitWithBusy((busy) => (savingGoal = busy), { reset: false })}
	>
		<label class="field inline">
			<span>학습 목표</span>
			<select
				name="learningGoal"
				disabled={savingGoal}
				onchange={(event) => event.currentTarget.form?.requestSubmit()}
			>
				{#each LEARNING_GOAL_OPTIONS.general as goal (goal)}
					<option value={goal} selected={data.learningGoal === goal}>{LEARNING_GOALS[goal]}</option>
				{/each}
				<optgroup label="학술">
					{#each LEARNING_GOAL_OPTIONS.academic as goal (goal)}
						<option value={goal} selected={data.learningGoal === goal}
							>{LEARNING_GOALS[goal]}</option
						>
					{/each}
				</optgroup>
				<optgroup label="시험 준비">
					{#each LEARNING_GOAL_OPTIONS.exams as goal (goal)}
						<option value={goal} selected={data.learningGoal === goal}
							>{LEARNING_GOALS[goal]}</option
						>
					{/each}
				</optgroup>
			</select></label
		>
		<p class="caption" aria-live="polite">
			{form?.message ??
				(data.learningGoal === 'toeic'
					? 'TOEIC 준비 어휘 목록의 단어를 먼저 출제해요.'
					: '새 단어는 선택한 목표에 맞춰 우선 출제해요.')}
		</p>
	</form>
</details>

{#key data.learningGoal + data.directionMode}
	<QuizSession pageData={data} game={data.game} />
{/key}

<style>
	.settings {
		margin-bottom: var(--spacing-2);
	}

	.settings[open] {
		display: grid;
		gap: var(--spacing-3);
		max-width: 28rem;
		margin-bottom: var(--spacing-4);
	}

	.settings p {
		margin-top: var(--spacing-1);
	}
</style>
