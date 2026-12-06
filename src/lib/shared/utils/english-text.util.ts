// No imports: shared by SvelteKit code and the Node scripts in scripts/.

const TYPOGRAPHIC_APOSTROPHES = /[‘’´`]/g;

/** Replaces typographic apostrophes (‘ ’ ´ `) with the ASCII apostrophe a keyboard types. */
export function normalizeApostrophes(text: string): string {
	return text.replace(TYPOGRAPHIC_APOSTROPHES, "'");
}

export function hasTypographicApostrophe(text: string): boolean {
	return /[‘’´`]/.test(text);
}

export function stripDiacritics(text: string): string {
	return text.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
}

/**
 * Comparison key for English answers and voca lookups: trimmed, single-spaced, lowercase,
 * ASCII apostrophes, no accents. Phone keyboards turn ' into ’ (smart punctuation) and
 * accents are hard to type (début, café), so neither should decide correctness.
 */
export function normalizeEnglishAnswer(text: string): string {
	return stripDiacritics(normalizeApostrophes(text.trim().replace(/\s+/g, ' '))).toLowerCase();
}

/** Possible base forms of a regular inflection (studies → study, stopped → stop, making → make). */
export function deinflectionCandidates(token: string): string[] {
	const candidates = new Set<string>();
	const addStem = (stem: string) => {
		if (stem.length < 2) return;
		candidates.add(stem);
		candidates.add(`${stem}e`);
		if (/([b-df-hj-np-tv-z])\1$/.test(stem)) candidates.add(stem.slice(0, -1));
	};
	if (token.endsWith('ies')) candidates.add(`${token.slice(0, -3)}y`);
	if (token.endsWith('es')) candidates.add(token.slice(0, -2));
	if (token.endsWith('s') && !token.endsWith('ss')) candidates.add(token.slice(0, -1));
	if (token.endsWith('ied')) candidates.add(`${token.slice(0, -3)}y`);
	if (token.endsWith('ed')) addStem(token.slice(0, -2));
	if (token.endsWith('ing')) addStem(token.slice(0, -3));
	candidates.delete(token);
	return [...candidates];
}
