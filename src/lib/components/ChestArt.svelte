<script lang="ts">
	let { stacked = false, open = false }: { stacked?: boolean; open?: boolean } = $props();
</script>

<svg viewBox="0 0 72 62" fill="none">
	{#if open}
		<g stroke="#795535" stroke-width="2.5" stroke-linejoin="round">
			<path d="M13 27 8 12q-1-9 9-9h34q10 0 9 9l-5 15Z" fill="#d7ab73" />
			<path d="m17 27-4-13q0-6 6-6h30q6 0 6 6l-4 13Z" fill="#7d5636" />
			<path d="M10 25h48v9H10Z" fill="#5f4027" />
		</g>
		<g fill="#f3c65b" stroke="#c98f2c" stroke-width="1.5">
			<circle cx="21" cy="28" r="6" /><circle cx="47" cy="28" r="6" />
			<circle cx="34" cy="24" r="7" /><circle cx="28" cy="30" r="5" />
			<circle cx="41" cy="30" r="5" />
		</g>
		<path d="m34 20 1.2 3 3 1.2-3 1.2-1.2 3-1.2-3-3-1.2 3-1.2Z" fill="#fff6d8" />
		<path
			d="M10 32h48v22H10Z"
			fill="#bb8655"
			stroke="#795535"
			stroke-width="2.5"
			stroke-linejoin="round"
		/>
		<path d="M19 33v20m30-20v20M11 34h46" stroke="#efd49e" stroke-width="4" />
		<rect
			x="29"
			y="31"
			width="10"
			height="12"
			rx="3"
			fill="#f1d69c"
			stroke="#8a623b"
			stroke-width="2"
		/>
	{:else}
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
	{/if}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		height: auto;
	}
</style>
