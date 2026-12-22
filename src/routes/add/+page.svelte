<script lang="ts">
	import AddCreatedPanel from './_components/AddCreatedPanel.svelte';
	import AddCreateSection from './_components/AddCreateSection.svelte';
	import AddGenerationErrorPanel from './_components/AddGenerationErrorPanel.svelte';
	import AddReviewPanel from './_components/AddReviewPanel.svelte';
	import AddSearchSection from './_components/AddSearchSection.svelte';

	import type { ActionData, PageData } from './$types';
	import type { AddContextValues } from './add-view';

	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import { LANGUAGE_CODES } from '$lib/shared/types/general.type';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	let isDirectAdding = $state(false);
	let directSearchText = $state('');

	const context = $derived<AddContextValues>({
		sourceText: form?.sourceText ?? '',
		targetLang: form?.targetLang ?? LANGUAGE_CODES.EN,
		targetText: form?.targetText ?? '',
		meaningHint: form?.meaningHint ?? ''
	});
	const createdResult = $derived(form?.success === true && form.step === 'create' ? form : null);
	const reviewResult = $derived(form?.step === 'review' ? form : null);
	const generationError = $derived(
		form?.success === false && form.step === 'generate-error' ? form : null
	);
	const canDirectAdd = $derived(
		form?.options != null && !(form.success === false && form.step === 'search')
	);

	function startDirectAdd(): void {
		directSearchText = context.sourceText;
		isDirectAdding = true;
	}

	function resetToSearch(): void {
		isDirectAdding = false;
		directSearchText = '';
		void goto(resolve('/add'), { invalidateAll: true, replaceState: true });
	}
</script>

<div class="page">
	<PageHeader title="단어 추가" description="단어를 찾아 원하는 뜻과 예문을 고르면 돼요.">
		<span class="game-pill">예문이 있는 단어 {data.vocaWithExamplesCount.toLocaleString()}개</span>
	</PageHeader>

	{#if createdResult}
		<AddCreatedPanel
			{context}
			createdVoca={createdResult.createdVoca}
			queuedForReview={createdResult.queuedForReview}
			wasAlreadyRegistered={createdResult.wasAlreadyRegistered}
			isAlreadyLearning={createdResult.isAlreadyLearning}
			error={createdResult.error}
			onAddAnother={resetToSearch}
		/>
	{:else if reviewResult?.reviewVoca}
		<AddReviewPanel
			{context}
			reviewVoca={reviewResult.reviewVoca}
			reviewExamples={reviewResult.reviewExamples ?? []}
			selectedExampleIndices={reviewResult.selectedExampleIndices ?? []}
			selectedVocaId={reviewResult.selectedVocaId ?? ''}
			pendingReviewJson={reviewResult.pendingReviewJson}
			pendingReviewSignature={reviewResult.pendingReviewSignature}
			error={reviewResult.error}
			onCancel={resetToSearch}
		/>
	{:else if generationError}
		<AddGenerationErrorPanel
			{context}
			selectedVocaId={generationError.selectedVocaId ?? ''}
			error={generationError.error}
			onCancel={resetToSearch}
		/>
	{:else}
		{#if isDirectAdding}
			<AddCreateSection
				{context}
				searchedText={directSearchText}
				onCancel={resetToSearch}
				error={form?.error}
			/>
		{:else}
			<AddSearchSection
				{context}
				options={form?.options ?? null}
				selectedVocaId={form?.selectedVocaId}
				error={form?.step === 'search' ? form.error : undefined}
				onDirectAdd={canDirectAdd ? startDirectAdd : undefined}
			/>
		{/if}
	{/if}
</div>
