<script lang="ts">
	import AddHiddenInputs from './AddHiddenInputs.svelte';
	import AddVocaSummary from './AddVocaSummary.svelte';

	import type { AddContextValues, AddVocaSummary as AddVocaSummaryData } from '../add-view';

	import { enhance } from '$app/forms';
	import { LANGUAGE_CODES } from '$lib/shared/types/general.type';
	import { submitWithBusy } from '$lib/shared/utils/form.util';

	let {
		context,
		options,
		selectedVocaId,
		error,
		onDirectAdd
	}: {
		context: AddContextValues;
		options: AddVocaSummaryData[] | null;
		selectedVocaId: string | null | undefined;
		error?: string;
		onDirectAdd?: () => void;
	} = $props();

	let isGenerating = $state(false);
	let isSearching = $state(false);
	let isBusy = $derived(isSearching || isGenerating);
</script>

<form
	method="POST"
	action="?/search"
	class="game-card stack"
	aria-busy={isSearching}
	use:enhance={submitWithBusy((busy) => (isSearching = busy))}
>
	<label class="field">
		<span>한국어 또는 영어 단어</span>
		<div class="search">
			<input
				name="sourceText"
				value={context.sourceText}
				placeholder="예: 나무 또는 tree"
				autocomplete="off"
				enterkeyhint="search"
				maxlength="100"
				pattern=".*[A-Za-z가-힣ㄱ-ㅣ].*"
				title="한글이나 영문을 하나 이상 입력해 주세요."
				disabled={isBusy}
				required
			/>
			<button class="button" type="submit" disabled={isBusy}>
				{isSearching ? '찾는 중…' : '찾기'}
			</button>
		</div>
	</label>
	<input name="targetLang" type="hidden" value={LANGUAGE_CODES.EN} />
	{#if error}
		<p class="notice danger" role="alert">{error}</p>
	{/if}
</form>

{#if options != null}
	<section class="game-card stack">
		<h2>검색 결과</h2>

		{#if options.length === 0}
			<p>사전에 없는 단어예요. 뜻을 알려 주면 새로 만들 수 있어요.</p>
			{#if onDirectAdd}
				<div class="actions">
					<button type="button" class="button" onclick={onDirectAdd}>직접 추가하기</button>
				</div>
			{/if}
		{:else}
			<form
				method="POST"
				action="?/create"
				class="stack"
				aria-busy={isGenerating}
				use:enhance={submitWithBusy((busy) => (isGenerating = busy))}
			>
				<AddHiddenInputs {context} />

				<div class="stack">
					{#each options as option (option._id)}
						<label class="game-inset choice">
							<input
								type="radio"
								name="selectedVocaId"
								value={option._id}
								checked={selectedVocaId === option._id}
								disabled={isBusy}
								required
							/>

							<div class="stack">
								<AddVocaSummary voca={option} />
							</div>
						</label>
					{/each}
				</div>

				<div class="actions">
					{#if onDirectAdd}
						<button type="button" class="text-button start" onclick={onDirectAdd} disabled={isBusy}
							>원하는 뜻이 없나요? 직접 추가하기</button
						>
					{/if}
					<button class="button" type="submit" disabled={isBusy}>
						{isGenerating ? '예문 만드는 중…' : '예문 만들기'}
					</button>
				</div>
			</form>
		{/if}
	</section>
{/if}

<style>
	.search {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--spacing-3);
	}
</style>
