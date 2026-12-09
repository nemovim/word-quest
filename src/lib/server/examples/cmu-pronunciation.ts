import data from './cmudict/data.js';

type WordPronunciation = { word: string; candidates: string[] };

function parseDictionaryLine(rawLine: string): { key: string; pronunciation: string } | null {
	const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
	const spaceIdx = line.indexOf(' ');
	if (spaceIdx <= 0) return null;

	let keyEnd = spaceIdx;
	if (line.charCodeAt(keyEnd - 1) === 41) {
		const openIdx = line.lastIndexOf('(', keyEnd - 2);
		if (openIdx > 0 && openIdx + 1 < keyEnd - 1) {
			let allDigits = true;
			for (let k = openIdx + 1; k < keyEnd - 1; k++) {
				const code = line.charCodeAt(k);
				if (code < 48 || code > 57) {
					allDigits = false;
					break;
				}
			}
			if (allDigits) keyEnd = openIdx;
		}
	}

	const key = line.slice(0, keyEnd);
	let valStart = spaceIdx + 1;
	while (valStart < line.length && line.charCodeAt(valStart) === 32) valStart++;

	let valEnd = line.length;
	const hashIdx = line.indexOf('#', valStart);
	if (hashIdx !== -1) {
		const prev = line.charCodeAt(hashIdx - 1);
		if (prev === 32 || prev === 9) valEnd = hashIdx - 1;
	}
	while (
		valEnd > valStart &&
		(line.charCodeAt(valEnd - 1) === 32 || line.charCodeAt(valEnd - 1) === 9)
	) {
		valEnd--;
	}
	if (valEnd <= valStart) return null;

	return { key, pronunciation: line.slice(valStart, valEnd) };
}

function lookupWordInData(target: string): string[] {
	const length = data.length;
	let lo = 0;
	let hi = length;

	while (lo < hi) {
		const mid = (lo + hi) >>> 1;
		const lineStart = mid === 0 ? 0 : data.lastIndexOf('\n', mid - 1) + 1;
		const nl = data.indexOf('\n', lineStart);
		const lineEnd = nl === -1 ? length : nl;
		const parsed = parseDictionaryLine(data.slice(lineStart, lineEnd));
		if (parsed != null && parsed.key < target) {
			lo = nl === -1 ? length : nl + 1;
		} else {
			hi = lineStart;
		}
	}

	const candidates: string[] = [];
	let pos = lo;
	let scannedLines = 0;
	while (pos < length) {
		const nl = data.indexOf('\n', pos);
		const lineEnd = nl === -1 ? length : nl;
		const parsed = parseDictionaryLine(data.slice(pos, lineEnd));
		pos = nl === -1 ? length : nl + 1;
		scannedLines += 1;
		if (parsed == null) continue;
		if (parsed.key === target) {
			if (!candidates.includes(parsed.pronunciation)) {
				candidates.push(parsed.pronunciation);
			}
			continue;
		}
		if (candidates.length > 0 || scannedLines > 3) break;
	}

	if (candidates.length === 0) {
		let backPos = lo;
		for (let step = 0; step < 3 && backPos > 0; step += 1) {
			const prevNl = data.lastIndexOf('\n', backPos - 2);
			const lineStart = prevNl === -1 ? 0 : prevNl + 1;
			const parsed = parseDictionaryLine(data.slice(lineStart, backPos - 1));
			backPos = lineStart;
			if (parsed != null && parsed.key === target && !candidates.includes(parsed.pronunciation)) {
				candidates.unshift(parsed.pronunciation);
			}
		}
	}

	return candidates;
}

const IPA_PHONES: Record<string, string> = {
	AA: 'ɑ',
	AE: 'æ',
	AO: 'ɔ',
	AW: 'aʊ',
	AY: 'aɪ',
	EH: 'ɛ',
	EY: 'eɪ',
	IH: 'ɪ',
	IY: 'i',
	OW: 'oʊ',
	OY: 'ɔɪ',
	UH: 'ʊ',
	UW: 'u',
	B: 'b',
	CH: 'tʃ',
	D: 'd',
	DH: 'ð',
	F: 'f',
	G: 'ɡ',
	HH: 'h',
	JH: 'dʒ',
	K: 'k',
	L: 'l',
	M: 'm',
	N: 'n',
	NG: 'ŋ',
	P: 'p',
	R: 'ɹ',
	S: 's',
	SH: 'ʃ',
	T: 't',
	TH: 'θ',
	V: 'v',
	W: 'w',
	Y: 'j',
	Z: 'z',
	ZH: 'ʒ'
};

// CMUdict marks vowels, not syllable boundaries. Use a conservative English
// maximal-onset approximation to position the IPA stress mark for display.
const MULTI_PHONE_ONSETS = new Set([
	'P R',
	'P L',
	'P Y',
	'B R',
	'B L',
	'B Y',
	'T R',
	'T W',
	'T Y',
	'D R',
	'D W',
	'D Y',
	'K R',
	'K L',
	'K W',
	'K Y',
	'G R',
	'G L',
	'G W',
	'G Y',
	'F R',
	'F L',
	'F Y',
	'V R',
	'V Y',
	'TH R',
	'TH W',
	'TH Y',
	'SH R',
	'SH W',
	'S P',
	'S T',
	'S K',
	'S M',
	'S N',
	'S L',
	'S W',
	'S F',
	'S P R',
	'S P L',
	'S T R',
	'S K R',
	'S K W',
	'HH Y',
	'M Y',
	'N Y'
]);
const VOWELS = new Set([
	'AA',
	'AE',
	'AH',
	'AO',
	'AW',
	'AY',
	'EH',
	'ER',
	'EY',
	'IH',
	'IY',
	'OW',
	'OY',
	'UH',
	'UW'
]);

type ParsedCmuPhone = { phone: string; stress?: string; ipa: string };

function parseCmuPhone(token: string): ParsedCmuPhone {
	const match = /^([A-Z]+)([012])?$/u.exec(token);
	if (!match) throw new Error(`Invalid CMU phone: ${token}`);
	const [, phone, stress] = match;
	const ipa =
		phone === 'AH'
			? stress === '0'
				? 'ə'
				: 'ʌ'
			: phone === 'ER'
				? stress === '0'
					? 'ɚ'
					: 'ɝ'
				: IPA_PHONES[phone];
	if (!ipa) throw new Error(`Unknown CMU phone: ${phone}`);
	return { phone, stress, ipa };
}

function estimateStressMarkers(phones: ParsedCmuPhone[]): Map<number, string> {
	const vowelIndices = phones.flatMap((part, i) => (VOWELS.has(part.phone) ? [i] : []));
	if (!vowelIndices.length) throw new Error('CMU pronunciation has no vowel.');
	const markers = new Map<number, string>();
	if (vowelIndices.length <= 1) return markers;

	for (let n = 0; n < vowelIndices.length; n++) {
		const current = vowelIndices[n];
		const stress = phones[current].stress;
		if (stress !== '1' && stress !== '2') continue;
		let onset = n === 0 ? 0 : current;
		if (n > 0) {
			const previous = vowelIndices[n - 1];
			for (let j = previous + 1; j < current; j++) {
				const cluster = phones.slice(j, current).map((part) => part.phone);
				if (
					(cluster.length === 1 && cluster[0] !== 'NG') ||
					MULTI_PHONE_ONSETS.has(cluster.join(' '))
				) {
					onset = j;
					break;
				}
			}
		}
		markers.set(onset, stress === '1' ? 'ˈ' : 'ˌ');
	}
	return markers;
}

function cmuWordToIpa(pronunciation: string): string {
	const phones = pronunciation.trim().split(/\s+/u).map(parseCmuPhone);
	const markers = estimateStressMarkers(phones);
	return phones.map((part, i) => `${markers.get(i) ?? ''}${part.ipa}`).join('');
}

/** Render the CMU source as broad IPA. Stress syllable onsets are estimated. */
export function cmuPronunciationsToIpa(pronunciations: string[]): string {
	if (!pronunciations.length) throw new Error('At least one CMU pronunciation is required.');
	return `/${pronunciations.map(cmuWordToIpa).join(' ')}/`;
}

/** Invalid or missing legacy data must not prevent a quiz answer from displaying. */
export function storedCmuPronunciationToIpa(value: string | undefined): string | undefined {
	if (!value?.trim()) return undefined;
	try {
		return cmuPronunciationsToIpa(value.split('|').map((word) => word.trim()));
	} catch {
		return undefined;
	}
}

/** Reject unsupported characters rather than silently omitting them. */
export function lookupCmuPronunciations(answer: string): {
	words: WordPronunciation[];
	missing: string[];
} {
	const normalized = answer.normalize('NFKC').replace(/[‘’]/g, "'").trim().toLowerCase();
	if (!normalized || /[^a-z'\s-]/.test(normalized)) return { words: [], missing: [answer] };
	const tokens = normalized.split(/[\s-]+/).filter(Boolean);
	if (!tokens.length) return { words: [], missing: [answer] };
	const words = tokens.map((word) => ({ word, candidates: lookupWordInData(word) }));
	return {
		words,
		missing: words.filter((word) => !word.candidates.length).map((word) => word.word)
	};
}
