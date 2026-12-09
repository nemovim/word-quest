// Parses Open English WordNet (WN-LMF XML) into a lemma index and looks up
// same-part-of-speech synonyms for registered vocas. Kept free of I/O so it can be tested.

export type WordnetPos = 'noun' | 'verb' | 'adjective' | 'adverb';

type WordnetEntry = {
	lemma: string;
	pos: WordnetPos;
	forms: string[];
	synsetIds: string[];
};

export type WordnetIndex = {
	/** `${pos}:${lemma}` -> entries (a lemma can have several entries per POS) */
	entriesByKey: Map<string, WordnetEntry[]>;
	/** synset id -> member entries */
	membersBySynset: Map<string, WordnetEntry[]>;
};

export type SynonymLookup = {
	/** The target was found in WordNet with the same part of speech. */
	found: boolean;
	/** Number of WordNet senses (synsets) of the target. */
	senseCount: number;
	/** Lowercase synonym lemmas, excluding the target itself. */
	lemmas: string[];
	/** Lemmas plus their irregular forms (e.g. "went"), lowercase, deduplicated. */
	texts: string[];
};

const POS_BY_WORDNET_CODE: Record<string, WordnetPos> = {
	n: 'noun',
	v: 'verb',
	a: 'adjective',
	s: 'adjective',
	r: 'adverb'
};

const XML_ENTITIES: Record<string, string> = {
	amp: '&',
	apos: "'",
	quot: '"',
	lt: '<',
	gt: '>'
};

export function decodeXmlText(value: string): string {
	return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
		if (entity[0] === '#') {
			const code =
				entity[1].toLowerCase() === 'x'
					? Number.parseInt(entity.slice(2), 16)
					: Number.parseInt(entity.slice(1), 10);
			return Number.isFinite(code) ? String.fromCodePoint(code) : match;
		}
		return XML_ENTITIES[entity] ?? match;
	});
}

export function normalizeLemma(value: string): string {
	return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function attribute(tag: string, name: string): string | undefined {
	const match = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
	return match == null ? undefined : decodeXmlText(match[1]);
}

function pushToMap<K, V>(map: Map<K, V[]>, key: K, value: V): void {
	const list = map.get(key);
	if (list == null) map.set(key, [value]);
	else list.push(value);
}

export function parseWordnetXml(xml: string): WordnetIndex {
	const entriesByKey = new Map<string, WordnetEntry[]>();
	const membersBySynset = new Map<string, WordnetEntry[]>();
	const entryPattern = /<LexicalEntry\b[^>]*>([\s\S]*?)<\/LexicalEntry>/g;

	for (const [, body] of xml.matchAll(entryPattern)) {
		const lemmaTag = /<Lemma\b[^>]*>/.exec(body)?.[0];
		if (lemmaTag == null) continue;
		const writtenForm = attribute(lemmaTag, 'writtenForm');
		const pos = POS_BY_WORDNET_CODE[attribute(lemmaTag, 'partOfSpeech') ?? ''];
		if (!writtenForm || pos == null) continue;

		const entry: WordnetEntry = {
			lemma: normalizeLemma(writtenForm),
			pos,
			forms: [...body.matchAll(/<Form\b[^>]*>/g)]
				.map(([tag]) => attribute(tag, 'writtenForm'))
				.filter((form): form is string => Boolean(form))
				.map(normalizeLemma),
			synsetIds: [...body.matchAll(/<Sense\b[^>]*>/g)]
				.map(([tag]) => attribute(tag, 'synset'))
				.filter((id): id is string => Boolean(id))
		};

		pushToMap(entriesByKey, `${pos}:${entry.lemma}`, entry);
		for (const synsetId of entry.synsetIds) pushToMap(membersBySynset, synsetId, entry);
	}

	return { entriesByKey, membersBySynset };
}

export function toWordnetPos(partOfSpeech: string): WordnetPos | null {
	return partOfSpeech === 'noun' ||
		partOfSpeech === 'verb' ||
		partOfSpeech === 'adjective' ||
		partOfSpeech === 'adverb'
		? partOfSpeech
		: null;
}

/**
 * Collects every same-POS synonym of the target across all of its WordNet senses.
 * The voca's sense is not disambiguated: the result is meant as a cheap candidate
 * filter before a context check, so over-inclusion is preferred to misses.
 */
export function lookupSynonyms(
	index: WordnetIndex,
	targetText: string,
	partOfSpeech: string
): SynonymLookup {
	const pos = toWordnetPos(partOfSpeech);
	const target = normalizeLemma(targetText);
	const entries = pos == null ? undefined : index.entriesByKey.get(`${pos}:${target}`);
	if (entries == null || entries.length === 0) {
		return { found: false, senseCount: 0, lemmas: [], texts: [] };
	}

	const synsetIds = new Set(entries.flatMap((entry) => entry.synsetIds));
	const lemmas = new Set<string>();
	const texts = new Set<string>();

	for (const synsetId of synsetIds) {
		for (const member of index.membersBySynset.get(synsetId) ?? []) {
			if (member.lemma === target) continue;
			lemmas.add(member.lemma);
			texts.add(member.lemma);
			for (const form of member.forms) if (form !== target) texts.add(form);

			const verbEnd = member.lemma.indexOf(' ');
			if (pos !== 'verb' || verbEnd === -1) continue;
			const verb = member.lemma.slice(0, verbEnd);
			const particle = member.lemma.slice(verbEnd);
			for (const entry of index.entriesByKey.get(`verb:${verb}`) ?? []) {
				for (const form of entry.forms) {
					const phrase = form + particle;
					if (phrase !== target) texts.add(phrase);
				}
			}
		}
	}

	return {
		found: true,
		senseCount: synsetIds.size,
		lemmas: [...lemmas].sort(),
		texts: [...texts].sort()
	};
}
