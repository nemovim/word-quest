<script lang="ts">
	import QuizSession from './_components/QuizSession.svelte';
	let { data } = $props();
</script>

<QuizSession pageData={data} game={data.game} />
