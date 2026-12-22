import type { SubmitFunction } from '@sveltejs/kit';

/** Reports a form as busy from its submission until the page shows the result. */
export function submitWithBusy(
	setBusy: (busy: boolean) => void,
	options?: { reset?: boolean }
): SubmitFunction {
	return () => {
		setBusy(true);

		return async ({ update }) => {
			try {
				await update(options);
			} finally {
				setBusy(false);
			}
		};
	};
}
