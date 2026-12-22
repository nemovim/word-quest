<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	const missing = $derived(page.status === 404);
</script>

<svelte:head><title>{missing ? '없는 페이지' : '오류'} · Word Quest</title></svelte:head>

<section class="page game-card">
	<h1>{missing ? '길을 잃었어요' : '문제가 생겼어요'}</h1>
	<p>
		{missing
			? '찾으시는 페이지가 없거나 옮겨졌어요.'
			: '잠시 후 다시 시도해 주세요. 학습 기록은 답을 확인할 때마다 저장돼요.'}
	</p>
	{#if !missing && page.error?.message}<p class="caption">{page.error.message}</p>{/if}
	<div class="actions">
		{#if !missing}
			<button class="button secondary" onclick={() => location.reload()}>다시 시도</button>
		{/if}
		<a class="button" href={resolve('/')}>홈으로</a>
	</div>
</section>
