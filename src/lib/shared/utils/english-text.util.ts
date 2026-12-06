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
