// Reviewed spelling corrections for stored English text (voca targets and example sentences).
// Found by comparing non-dictionary tokens with WordNet/CMUdict words; each entry was checked by hand.
// Matching is whole-word and case-insensitive; the first letter's case is preserved.

export const ENGLISH_TYPO_FIXES: ReadonlyArray<readonly [typo: string, fix: string]> = [
	['assualt', 'assault'],
	['bizzare', 'bizarre'],
	['capentry', 'carpentry'],
	['committment', 'commitment'],
	['complextion', 'complexion'],
	['compulsary', 'compulsory'],
	['conjuctiva', 'conjunctiva'],
	['customizaton', 'customization'],
	['dessicant', 'desiccant'],
	['embarassment', 'embarrassment'],
	['espeditionary', 'expeditionary'],
	['folorn', 'forlorn'],
	['guranteed', 'guaranteed'],
	['harmonous', 'harmonious'],
	['harrassment', 'harassment'],
	['hospitabillity', 'hospitality'],
	['indicisive', 'indecisive'],
	['larnyx', 'larynx'],
	['matress', 'mattress'],
	['missle', 'missile'],
	['monastry', 'monastery'],
	['obssessed', 'obsessed'],
	['pregancy', 'pregnancy'],
	['probablity', 'probability'],
	['repentence', 'repentance'],
	['steet', 'street'],
	['supprise', 'surprise'],
	['triumpant', 'triumphant'],
	['unshamed', 'unashamed'],
	['veneral', 'venereal'],
	['whooppee', 'whoopee'],
	['widly', 'wildly'],
	['wornout', 'worn-out'],
	// "solider" is a real word (more solid); only the soldier phrase is a typo.
	['hired solider', 'hired soldier']
];

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const TYPO_PATTERNS = ENGLISH_TYPO_FIXES.map(
	([typo, fix]) => [new RegExp(`\\b${escapeRegExp(typo)}\\b`, 'gi'), fix] as const
);

/** MongoDB regex source matching any listed typo (case-insensitive with the `i` option). */
export const ENGLISH_TYPO_REGEX_SOURCE = `\\b(${ENGLISH_TYPO_FIXES.map(([typo]) => escapeRegExp(typo)).join('|')})\\b`;

export function fixEnglishTypos(text: string): string {
	let result = text;
	for (const [pattern, fix] of TYPO_PATTERNS) {
		result = result.replace(pattern, (match) =>
			match[0] === match[0].toUpperCase() && match[0] !== match[0].toLowerCase()
				? fix[0].toUpperCase() + fix.slice(1)
				: fix
		);
	}
	return result;
}
