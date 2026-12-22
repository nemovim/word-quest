<script lang="ts">
	import FilledSentence from '$lib/components/FilledSentence.svelte';

	let { label, template, fillText }: { label: string; template: string; fillText: string } =
		$props();
</script>

<div>
	<small class="caption">{label}</small>
	<p><FilledSentence {template} {fillText} /></p>
</div>
