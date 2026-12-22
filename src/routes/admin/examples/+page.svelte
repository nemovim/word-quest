<script lang="ts">
	import type { ActionData, PageData } from './$types';

	import { enhance } from '$app/forms';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import { submitWithBusy } from '$lib/shared/utils/form.util';
	let { data, form }: { data: PageData; form: ActionData } = $props();
	let isBusy = $state(false);
	const submit = submitWithBusy((busy) => (isBusy = busy), { reset: false });
	const labels: Record<string, string> = {
		korean: '한국어',
		target: '대상 언어',
		matching: '의미 일치',
		pronunciation: '발음'
	};
</script>

<PageHeader
	title="보류 예문"
	description="불확실한 예문을 다시 검토하거나 고쳐서 승인해요. 최대 100개까지 보여요."
>
	{#if data.examples.length > 0}
		<form method="POST" action="?/retryAll" aria-busy={isBusy} use:enhance={submit}>
			<button class="button secondary" disabled={isBusy}
				>{isBusy ? '처리 중…' : '최대 25개 다시 검토'}</button
			>
		</form>
	{/if}
</PageHeader>
{#if form?.message}
	<p class="notice" class:success={form.success} class:danger={!form.success} role="status">
		{form.message}
	</p>
{/if}
{#if data.examples.length === 0}<section class="game-card">
		<p>보류된 예문이 없어요.</p>
	</section>{/if}
{#each data.examples as item (item._id)}
	<article class="game-card stack">
		<h2>{item.input.sourceText} · {item.input.targetText}</h2>
		<p>{item.input.sourceDefinition} / {item.input.targetDefinition}</p>
		{#each item.history.slice(-1) as record (record.at.toString())}
			{#if record.reason?.startsWith('cmudict_missing:')}
				<p>CMUdict에 없는 단어: {record.reason.slice('cmudict_missing:'.length)}</p>
			{:else if record.reason === 'cmudict_selection_uncertain'}
				<p>문맥에 맞는 사전 발음을 선택하지 못했습니다.</p>
			{:else if record.reason === 'example_review_uncertain'}
				<p>예문 또는 빈칸의 의미 일치 여부가 불확실합니다.</p>
			{/if}
			{#each record.attempts as attempt (attempt.model)}
				<p class="evidence">
					<span class="game-pill soft">{attempt.model}</span>
					{#if attempt.verdict}<span class="game-pill">검토: {attempt.verdict}</span>{/if}
					{#each Object.entries(attempt.probabilities) as [key, value] (key)}<span class="game-pill"
							>{labels[key] ?? key}: {typeof value === 'number' ? value.toFixed(2) : '-'}</span
						>{/each}
				</p>
			{/each}
		{/each}
		<form method="POST" action="?/approve" class="stack" aria-busy={isBusy} use:enhance={submit}>
			<input type="hidden" name="id" value={item._id} />
			<div class="field-grid">
				<label class="field"
					><span>한국어 문장</span><input
						name="sourceSentence"
						value={item.input.sourceSentence}
						required
					/></label
				>
				<label class="field"
					><span>한국어 빈칸</span><input
						name="sourceAnswer"
						value={item.input.sourceAnswer}
						required
					/></label
				>
				<label class="field"
					><span>대상 언어 문장</span><input
						name="targetSentence"
						value={item.input.targetSentence}
						required
					/></label
				>
				<label class="field"
					><span>대상 언어 빈칸</span><input
						name="targetAnswer"
						value={item.input.targetAnswer}
						required
					/></label
				>
				<label class="field"
					><span>발음</span><input
						name="targetPronunciation"
						value={item.input.targetPronunciation}
						required
					/></label
				>
			</div>
			<div class="actions">
				<button class="button main" type="submit" disabled={isBusy}
					>{isBusy ? '처리 중…' : '수정 후 승인'}</button
				>
				<button class="button secondary" formaction="?/retry" formnovalidate disabled={isBusy}
					>다시 검토</button
				>
				<button
					class="button danger start"
					formaction="?/reject"
					formnovalidate
					disabled={isBusy}
					onclick={(event) => {
						if (!confirm('이 예문을 제외할까요?')) event.preventDefault();
					}}>제외</button
				>
			</div>
		</form>
	</article>
{/each}

<style>
	.evidence {
		display: flex;
		flex-wrap: wrap;
		gap: var(--spacing-1);
	}
</style>
