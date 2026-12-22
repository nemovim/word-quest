<script lang="ts">
	import Forge from '$lib/components/Forge.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	let { data, form } = $props();
</script>

<div class="page">
	<PageHeader title="대장간" />
	<Forge game={data.game} currentLevel={data.currentLevel} {form} />
</div>
