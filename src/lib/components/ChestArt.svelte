<script lang="ts">
	let { stacked = false }: { stacked?: boolean } = $props();
</script>

<svg viewBox="0 0 72 62" fill="none">
	{#if stacked}<path
			d="M17 16h42v33H17Z"
			fill="#dac29f"
			stroke="#b8956b"
			stroke-width="2"
			transform="rotate(9 38 32)"
		/>{/if}
	<path
		d="M10 27h48v26H10Z"
		fill="#bb8655"
		stroke="#795535"
		stroke-width="2.5"
		stroke-linejoin="round"
	/>
	<path
		d="M10 27v-6q0-12 12-12h24q12 0 12 12v6Z"
		fill="#d7ab73"
		stroke="#795535"
		stroke-width="2.5"
	/>
	<path d="M19 11v40m29-40v40M10 29h48" stroke="#efd49e" stroke-width="4" />
	<rect
		x="29"
		y="24"
		width="10"
		height="13"
		rx="3"
		fill="#f1d69c"
		stroke="#8a623b"
		stroke-width="2"
	/>
	<path d="M34 28v5" stroke="#8a623b" stroke-width="2" stroke-linecap="round" />
	<path d="m62 6 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#c69a53" />
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		height: auto;
	}
</style>
