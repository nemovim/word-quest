// Rule-based detection of vocas that are not worth learning as English vocabulary.
// Pure functions: dictionary lookups are passed in so the rules can be tested.

import { stripDiacritics } from '../src/lib/shared/utils/english-text.util.ts';

import type { QuizExclusionRule } from '../src/lib/shared/types/voca.type.ts';

const INITIALS = [
	'g',
	'kk',
	'n',
	'd',
	'tt',
	'r',
	'm',
	'b',
	'pp',
	's',
	'ss',
	'',
	'j',
	'jj',
	'ch',
	'k',
	't',
	'p',
	'h'
];
const MEDIALS = [
	'a',
	'ae',
	'ya',
	'yae',
	'eo',
	'e',
	'yeo',
	'ye',
	'o',
	'wa',
	'wae',
	'oe',
	'yo',
	'u',
	'wo',
	'we',
	'wi',
	'yu',
	'eu',
	'ui',
	'i'
];
const FINALS = [
	'',
	'k',
	'k',
	'k',
	'n',
	'n',
	'n',
	't',
	'l',
	'k',
	'm',
	'l',
	'l',
	'l',
	'p',
	'l',
	'm',
	'p',
	'p',
	't',
	't',
	'ng',
	't',
	't',
	'k',
	't',
	'p',
	't'
];
const HANGUL_BASE = 0xac00;
const HANGUL_LAST = 0xd7a3;

/** Max edit distance (relative to the longer string) to count as a romanization. */
const ROMANIZATION_MAX_DISTANCE_RATIO = 0.3;

export type ExclusionContext = {
	/** True when the token is an English dictionary word (WordNet lemma or CMUdict entry). */
	isEnglishWord: (token: string) => boolean;
	/** True when the lemma is a learnable English verb voca on its own. */
	isLearnableVerb: (lemma: string) => boolean;
	/** True when the Korean word is the source of a learnable English verb voca. */
	isLearnableKoreanVerb: (sourceText: string) => boolean;
	/** True when the lemma is a learnable English adjective voca on its own. */
	isLearnableAdjective: (lemma: string) => boolean;
	/** Irregular verb forms -> lemmas (e.g. "sung" -> ["sing"]). */
	irregularVerbLemmas: (form: string) => string[];
};

/** Revised Romanization without sound-change rules; close enough for similarity checks. */
export function romanizeHangul(text: string): string {
	let result = '';
	for (const char of text) {
		const code = char.codePointAt(0) ?? 0;
		if (code < HANGUL_BASE || code > HANGUL_LAST) continue;
		const offset = code - HANGUL_BASE;
		result +=
			INITIALS[Math.floor(offset / 588)] +
			MEDIALS[Math.floor((offset % 588) / 28)] +
			FINALS[offset % 28];
	}
	return result;
}

export function editDistance(left: string, right: string): number {
	let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
	for (let i = 1; i <= left.length; i += 1) {
		const current = [i];
		for (let j = 1; j <= right.length; j += 1) {
			current[j] = Math.min(
				previous[j] + 1,
				current[j - 1] + 1,
				previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1)
			);
		}
		previous = current;
	}
	return previous[right.length];
}

export function isJamoSource(sourceText: string): boolean {
	return /^[ㄱ-ㆎ]+$/u.test(sourceText.trim());
}

/**
 * The target spells the Korean source in Latin letters and contains at least one token
 * that is not an English word. English loanwords (알고리듬 → algorithm) are kept.
 */
export function isRomanizedKorean(
	sourceText: string,
	target: string,
	context: ExclusionContext
): boolean {
	const romanized = romanizeHangul(sourceText);
	const letters = target.replace(/[^a-z]/g, '');
	if (romanized.length < 2 || letters.length < 2) return false;

	const distance = editDistance(romanized, letters);
	if (distance / Math.max(romanized.length, letters.length) > ROMANIZATION_MAX_DISTANCE_RATIO)
		return false;

	return targetTokens(target).some((token) => !context.isEnglishWord(token));
}

function targetTokens(target: string): string[] {
	return target
		.split(/[\s-]+/)
		.map((token) => token.replace(/[^a-z']/g, '').replace(/'s$/, ''))
		.filter(Boolean);
}

/**
 * A multi-word target where a non-English token spells (part of) the Korean source,
 * e.g. 태백산 → Taebaeksan Mountain, 경복궁 → Gyeongbokgung Palace.
 */
export function isRomanizedCompound(
	sourceText: string,
	target: string,
	context: ExclusionContext
): boolean {
	if (!target.includes(' ')) return false;
	const romanized = romanizeHangul(sourceText);
	if (romanized.length < 2) return false;
	return targetTokens(target).some(
		(token) =>
			token.length >= 3 &&
			!context.isEnglishWord(token) &&
			(romanized.includes(token) ||
				editDistance(romanized.slice(0, token.length), token) <=
					Math.ceil(token.length * ROMANIZATION_MAX_DISTANCE_RATIO))
	);
}

/** A made-up "-ly" adverb that no English dictionary lists (가물가물 → flickeringly). */
export function isInventedAdverb(target: string, context: ExclusionContext): boolean {
	return /^[a-z]{3,}ly$/.test(target) && !context.isEnglishWord(target);
}

/**
 * "become + adjective" for a Korean "X지다" change-of-state verb when the adjective is
 * learnable on its own (맑아지다 → become clear). Collocations with go/get/turn are kept.
 */
export function isBecomeAdjective(
	sourceText: string,
	target: string,
	context: ExclusionContext
): boolean {
	const words = target.split(' ');
	return (
		words.length === 2 &&
		words[0] === 'become' &&
		sourceText.trim().endsWith('지다') &&
		context.isLearnableAdjective(words[1])
	);
}

/** Drops parenthetical context such as "(water) be supplied" or "bass[F] clef". */
export function stripParentheticals(target: string): string {
	return target
		.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

/** Candidate base verbs for a regular or irregular past participle. */
export function participleBaseCandidates(participle: string, context: ExclusionContext): string[] {
	const candidates = new Set(context.irregularVerbLemmas(participle));
	if (participle.endsWith('ied')) candidates.add(`${participle.slice(0, -3)}y`);
	if (participle.endsWith('ed')) {
		const stem = participle.slice(0, -2);
		candidates.add(stem);
		candidates.add(`${stem}e`);
		if (/([b-df-hj-np-tv-z])\1$/.test(stem)) candidates.add(stem.slice(0, -1));
	}
	candidates.delete(participle);
	return [...candidates];
}

/** 승인되다 → 승인하다, 존경받다 → 존경하다; null when the source is not a derived passive. */
export function koreanActiveVerb(sourceText: string): string | null {
	const match = /^(.+)(되다|받다|당하다)$/u.exec(sourceText.trim());
	return match == null ? null : `${match[1]}하다`;
}

/**
 * Both sides are mechanical passives of a learnable active pair: the Korean source is
 * "X되다/X받다/X당하다" with "X하다" registered as a learnable verb, and the target is
 * "be + past participle" of a learnable English verb. Stative passives on a non-passive
 * Korean word (걱정하다 → be worried, 놀라다 → be shocked) are kept.
 */
export function isPassiveDerived(
	sourceText: string,
	target: string,
	context: ExclusionContext
): boolean {
	const words = target.split(' ');
	if (words.length !== 2 || words[0] !== 'be') return false;
	const active = koreanActiveVerb(sourceText);
	if (active == null || !context.isLearnableKoreanVerb(active)) return false;
	return participleBaseCandidates(words[1], context).some((base) => context.isLearnableVerb(base));
}

export function isBeingPhrase(target: string): boolean {
	return target.startsWith('being ');
}

/**
 * Mainstream words that WordNet and CMUdict happen to miss. Kept out of `rare-word`;
 * extend when a useful word is excluded only because of a dictionary gap. Entries are tokens:
 * lowercase, accents and punctuation dropped (hors d'oeuvre → doeuvre, shilly-shally → shilly, shally).
 */
const DICTIONARY_GAP_WORDS = new Set([
	'cinephile',
	'crucian',
	'customization',
	'dehumidification',
	'dehydrator',
	'deodorization',
	'deodorizer',
	'doeuvre',
	'ebook',
	'enoki',
	'fraidy',
	'heliocentrism',
	'humidification',
	'kendo',
	'netizen',
	'notarization',
	'officiator',
	'perilla',
	'reishi',
	'saggy',
	'scaredy',
	'shally',
	'shilly',
	'snaggletooth',
	'turkiye'
]);

/** Tokens this short are mostly abbreviations or interjections (DIY, Wi-Fi, erm). */
const RARE_WORD_MIN_LENGTH = 5;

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

/** A dictionary word, a regular inflection of one, or a compound of two (white+board). */
export function isKnownEnglishToken(token: string, context: ExclusionContext): boolean {
	if (token.length < RARE_WORD_MIN_LENGTH || DICTIONARY_GAP_WORDS.has(token)) return true;
	if (context.isEnglishWord(token)) return true;
	if (deinflectionCandidates(token).some((base) => context.isEnglishWord(base))) return true;
	for (let index = 3; index <= token.length - 3; index += 1) {
		if (context.isEnglishWord(token.slice(0, index)) && context.isEnglishWord(token.slice(index)))
			return true;
	}
	return false;
}

/**
 * The target contains a word that no English dictionary we use lists, even allowing for
 * inflections and compounds (moxibustion, photosensitization). All-caps acronyms in the
 * original spelling (TOEFL, KOSDAQ) and accents (début) are allowed.
 */
export function isRareWord(rawTarget: string, context: ExclusionContext): boolean {
	return stripParentheticals(stripDiacritics(rawTarget))
		.split(/[\s\-/;,]+/)
		.filter((token) => !/^[A-Z0-9&]+$/.test(token.replace(/[^A-Za-z0-9&]/g, '')))
		.map((token) =>
			token
				.toLowerCase()
				.replace(/'s$/, '')
				.replace(/[^a-z]/g, '')
		)
		.some((token) => token.length > 0 && !isKnownEnglishToken(token, context));
}

/** `target` must already be normalized: decoded, trimmed, single-spaced, lowercase. */
export function classifyQuizExclusion(
	voca: { sourceText: string; target: string; rawTarget?: string },
	context: ExclusionContext
): QuizExclusionRule | null {
	const target = stripParentheticals(voca.target) || voca.target;
	if (isJamoSource(voca.sourceText)) return 'jamo';
	if (
		isRomanizedKorean(voca.sourceText, target, context) ||
		isRomanizedCompound(voca.sourceText, target, context)
	)
		return 'romanized';
	if (isInventedAdverb(target, context)) return 'invented-adverb';
	if (isBeingPhrase(target)) return 'being-phrase';
	if (isPassiveDerived(voca.sourceText, target, context)) return 'passive-derived';
	if (isBecomeAdjective(voca.sourceText, target, context)) return 'become-adjective';
	if (isRareWord(voca.rawTarget ?? voca.target, context)) return 'rare-word';
	return null;
}
