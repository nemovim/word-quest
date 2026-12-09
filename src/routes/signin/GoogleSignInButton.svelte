<script lang="ts">
	import { signIn } from '@auth/sveltekit/client';
</script>

<button class="gsi-material-button" onclick={() => signIn('google')}>
	<div class="gsi-material-button-state"></div>
	<div class="gsi-material-button-content-wrapper">
		<div class="gsi-material-button-icon">
			<svg
				version="1.1"
				xmlns="http://www.w3.org/2000/svg"
				viewBox="0 0 48 48"
				xmlns:xlink="http://www.w3.org/1999/xlink"
				style="display: block;"
			>
				<path
					fill="#EA4335"
					d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
				></path>
				<path
					fill="#4285F4"
					d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
				></path>
				<path
					fill="#FBBC05"
					d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
				></path>
				<path
					fill="#34A853"
					d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
				></path>
				<path fill="none" d="M0 0h48v48H0z"></path>
			</svg>
		</div>
		<span class="gsi-material-button-contents">Google로 시작하기</span>
	</div>
</button>

<style>
	.gsi-material-button {
		position: relative;
		appearance: none;
		transition:
			background-color 0.218s,
			border-color 0.218s,
			box-shadow 0.218s;
		outline: none;
		border: 1px solid #747775;
		border-radius: 0.625rem;
		background-color: #fff;
		padding: 0 0.75rem;
		max-width: 400px;
		height: 2.5rem;
		overflow: hidden;
		color: #1f1f1f;
		font-size: var(--text-sm);
		font-family: 'Roboto', arial, sans-serif;
		letter-spacing: 0.0156rem;
		user-select: none;
		text-align: center;
		white-space: nowrap;
	}

	.gsi-material-button .gsi-material-button-icon {
		margin-right: 0.75rem;
		width: 1.25rem;
		min-width: 1.25rem;
		height: 1.25rem;
	}

	.gsi-material-button .gsi-material-button-content-wrapper {
		display: flex;
		justify-content: space-between;
		align-items: center;
		width: 100%;
		height: 100%;
	}

	.gsi-material-button .gsi-material-button-contents {
		flex-grow: 1;
		overflow: hidden;
		font-weight: 500;
		font-family: 'Roboto', arial, sans-serif;
		text-overflow: ellipsis;
	}

	.gsi-material-button .gsi-material-button-state {
		position: absolute;
		inset: 0;
		opacity: 0;
		transition: opacity 0.218s;
	}

	.gsi-material-button:disabled {
		cursor: default;
		border-color: #1f1f1f1f;
		background-color: #ffffff61;
	}

	.gsi-material-button:disabled .gsi-material-button-contents,
	.gsi-material-button:disabled .gsi-material-button-icon {
		opacity: 38%;
	}

	.gsi-material-button:not(:disabled):active .gsi-material-button-state,
	.gsi-material-button:not(:disabled):focus .gsi-material-button-state {
		opacity: 12%;
		background-color: #303030;
	}

	.gsi-material-button:not(:disabled):hover {
		box-shadow:
			0 1px 2px 0 rgba(60, 64, 67, 0.3),
			0 1px 3px 1px rgba(60, 64, 67, 0.15);
	}

	.gsi-material-button:not(:disabled):hover .gsi-material-button-state {
		opacity: 8%;
		background-color: #303030;
	}
</style>
