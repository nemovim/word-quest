<script lang="ts">
	import AddHiddenInputs from './AddHiddenInputs.svelte';
	import AddVocaSummary from './AddVocaSummary.svelte';

	import type { AddContextValues, AddVocaSummary as AddVocaSummaryData } from '../add-view';

	import { enhance } from '$app/forms';
	import { submitWithBusy } from '$lib/shared/utils/form.util';

	let {
		context,
		createdVoca,
		queuedForReview,
		wasAlreadyRegistered,
		isAlreadyLearning,
		error,
		onAddAnother
	}: {
		context: AddContextValues;
		createdVoca: AddVocaSummaryData & { _id: string };
		queuedForReview: boolean;
		wasAlreadyRegistered: boolean;
		isAlreadyLearning: boolean;
		error?: string;
		onAddAnother: () => void;
	} = $props();

	let isSubmitting = $state(false);
</script>

<section class="game-card stack">
	<h2>{wasAlreadyRegistered ? '이미 등록된 단어예요' : '단어를 추가했어요'}</h2>
	{#if wasAlreadyRegistered}<p class="caption">저장되어 있던 단어와 예문을 그대로 사용해요.</p>{/if}
	<AddVocaSummary voca={createdVoca} showScores />

	{#if error}
		<p class="notice danger" role="alert">{error}</p>
	{/if}

	{#if queuedForReview || isAlreadyLearning}
		<p class="notice success" role="status">
			{queuedForReview ? '암기할 단어에 추가했어요.' : '이미 암기 중인 단어예요.'}
		</p>
	{/if}

	<div class="actions">
		<button type="button" class="button secondary" onclick={onAddAnother} disabled={isSubmitting}>
			다른 단어 추가
		</button>
		{#if !queuedForReview && !isAlreadyLearning}
			<form
				method="POST"
				action="?/memorize"
				aria-busy={isSubmitting}
				use:enhance={submitWithBusy((busy) => (isSubmitting = busy))}
			>
				<AddHiddenInputs {context} />
				<input name="createdVocaId" type="hidden" value={createdVoca._id} />
				<input name="wasAlreadyRegistered" type="hidden" value={String(wasAlreadyRegistered)} />
				<button class="button" type="submit" disabled={isSubmitting}>
					{isSubmitting ? '추가 중…' : '이 단어 암기하기'}
				</button>
			</form>
		{/if}
	</div>
</section>
