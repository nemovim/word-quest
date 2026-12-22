<script lang="ts">
	import type { AddContextValues } from '../add-view';

	import { enhance } from '$app/forms';
	import { submitWithBusy } from '$lib/shared/utils/form.util';

	let {
		context,
		searchedText,
		onCancel,
		error
	}: {
		context: AddContextValues;
		searchedText: string;
		onCancel: () => void;
		error?: string;
	} = $props();

	let isGenerating = $state(false);
	const isKoreanSearch = $derived(/[가-힣ㄱ-ㅣ]/.test(searchedText));
</script>

<form
	method="POST"
	action="?/create"
	class="game-card stack"
	aria-busy={isGenerating}
	use:enhance={submitWithBusy((busy) => (isGenerating = busy))}
>
	<h2>직접 추가하기</h2>
	<p class="caption">원하는 단어나 뜻이 사전에 없다면 직접 추가할 수 있어요.</p>

	<label class="field">
		<span>검색한 단어 또는 표현</span>
		<input
			name={isKoreanSearch ? 'sourceText' : 'targetText'}
			value={searchedText}
			maxlength="150"
			readonly
			required
		/>
	</label>

	<input name="targetLang" type="hidden" value="en" />

	<label class="field">
		<span>{isKoreanSearch ? '외울 영어 단어 또는 표현' : '대응하는 한국어 단어 또는 표현'}</span>
		<input
			name={isKoreanSearch ? 'targetText' : 'sourceText'}
			value={isKoreanSearch
				? context.targetText
				: context.targetText === searchedText
					? context.sourceText
					: ''}
			maxlength={isKoreanSearch ? 150 : 100}
			disabled={isGenerating}
			required
		/>
	</label>

	<label class="field">
		<span>뜻 힌트</span>
		<textarea
			name="meaningHint"
			rows="3"
			maxlength="500"
			disabled={isGenerating}
			required
			placeholder="예: 한 장소에서 다른 장소로 움직인다는 뜻의 동사">{context.meaningHint}</textarea
		>
	</label>

	<p class="caption">같은 뜻의 단어가 이미 있다면 중복으로 만들지 않고 기존 단어를 사용해요.</p>

	{#if error}
		<p class="notice danger" role="alert">{error}</p>
	{/if}

	<div class="actions">
		<button type="button" class="button secondary" onclick={onCancel} disabled={isGenerating}>
			취소
		</button>
		<button class="button" type="submit" disabled={isGenerating}>
			{isGenerating ? '검증하고 만드는 중…' : '검증하고 예문 만들기'}
		</button>
	</div>
</form>
