<script lang="ts">
	import AddHiddenInputs from './AddHiddenInputs.svelte';

	import type { AddContextValues } from '../add-view';

	import { enhance } from '$app/forms';
	import { submitWithBusy } from '$lib/shared/utils/form.util';

	let {
		context,
		selectedVocaId,
		error,
		onCancel
	}: {
		context: AddContextValues;
		selectedVocaId: string;
		error: string;
		onCancel: () => void;
	} = $props();

	let isGenerating = $state(false);
</script>

<section class="game-card stack" aria-live="polite">
	<h2>예문 생성에 실패했어요</h2>
	<p class="notice danger" role="alert">{error}</p>
	<p>다시 생성하거나 다른 단어를 추가해 주세요.</p>

	<div class="actions">
		<button type="button" class="button secondary" onclick={onCancel} disabled={isGenerating}>
			다른 단어 추가
		</button>
		<form
			method="POST"
			action="?/create"
			aria-busy={isGenerating}
			use:enhance={submitWithBusy((busy) => (isGenerating = busy))}
		>
			<AddHiddenInputs {context} />
			<input name="selectedVocaId" type="hidden" value={selectedVocaId} />
			<button class="button" type="submit" disabled={isGenerating}>
				{isGenerating ? '다시 만드는 중…' : '예문 다시 만들기'}
			</button>
		</form>
	</div>
</section>
