<script lang="ts">
	import { splitQuizTemplate } from '$lib/shared/utils/answer.util';

	let { template, fillText }: { template: string; fillText: string } = $props();
	const parts = $derived(splitQuizTemplate(template));
</script>

{parts.before}<span class="highlight">{fillText}</span>{parts.after}
