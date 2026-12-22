import { normalizeApostrophes } from '../src/lib/shared/utils/english-text.util.ts';
import { decodeHtmlEntities } from '../src/lib/shared/utils/html-entity.util.ts';

import type { LearningTag } from '../src/lib/shared/types/learning-goal.type.ts';
import type { VocaCreate } from '../src/lib/shared/types/voca.type.ts';

export type VocaSense = Pick<
	VocaCreate,
	'targetText' | 'partOfSpeech' | 'sourceDefinition' | 'targetDefinition'
>;

const CORPUS_POS: Record<string, string> = {
	noun: 'NOUN',
	verb: 'VERB',
	adjective: 'ADJ',
	adverb: 'ADV',
	determiner: 'DET',
	pronoun: 'PRON',
	numeral: 'NUM',
	interjection: 'INTJ'
};
const LIST_POS: Record<string, string> = { n: 'NOUN', v: 'VERB', adj: 'ADJ', adv: 'ADV' };
const CONVERSATION_POS: Record<string, string> = {
	NoC: 'NOUN',
	Verb: 'VERB',
	Adj: 'ADJ',
	Adv: 'ADV',
	Det: 'DET',
	Pron: 'PRON',
	Num: 'NUM',
	Int: 'INTJ'
};
const ACADEMIC_EN =
	/\b(?:statistic(?:s|al|ally)|scholarly|academic (?:research|writing|journal)|research (?:method|paper|study|findings)|scientific (?:method|study|research)|experimental evidence|in (?:an?|the) (?:study|experiment)|mathematical)\b/i;
const ACADEMIC_KO = /통계(?:학|적|상)|학술(?:적|지| 연구)|연구 (?:방법|논문|결과)|수학(?:적|에서)/;
const DEFINITION_STOP_WORDS = new Set(
	'a an the or and of by to with in on at for from as is are be being that which used use something someone some any person way act'.split(
		' '
	)
);

export function normalizeLearningTerm(text: string) {
	return normalizeApostrophes(decodeHtmlEntities(text)).trim().toLowerCase().replace(/\s+/g, ' ');
}

export function learningSenseKey(voca: VocaSense) {
	return `${voca.partOfSpeech}:${normalizeLearningTerm(voca.targetText)}`;
}

export function readCsv(text: string, expected: string[]) {
	const [header, ...lines] = text.trim().split(/\r?\n/);
	if (expected.some((name, index) => header.split(',')[index] !== name)) {
		throw new Error(`Unexpected learning-goal dataset columns: ${header.slice(0, 120)}`);
	}
	return lines.map((line) => {
		const fields = [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(
			([, quoted, unquoted]) => quoted?.replaceAll('""', '"') ?? unquoted
		);
		if (fields.length < expected.length) throw new Error('Incomplete learning-goal dataset row.');
		return fields;
	});
}

export function definitionTerms(definition: string, word: string) {
	return new Set(
		(normalizeLearningTerm(definition).match(/[a-z]+/g) ?? [])
			.map((term) => term.replace(/(?<!s)s$/, ''))
			.filter((term) => term.length > 2 && term !== word && !DEFINITION_STOP_WORDS.has(term))
	);
}

export function matchesDefinition(gloss: Set<string>, reference: Set<string>) {
	const overlap = [...gloss].filter((word) => reference.has(word)).length;
	return overlap >= 2 && overlap / Math.min(gloss.size, reference.size) >= 0.5;
}

export function buildLearningTagClassifier(
	writtenCsv: string,
	spokenCsv: string,
	academicCsv: string,
	conversationTsv: string
) {
	const written = new Map<string, { frequency: number; count: number; academic: number }>();
	const peakWrittenByTerm = new Map<string, number>();
	let academicTotal = 0;
	let writtenTotal = 0;
	for (const [lemma, pos, count, frequency, , , academic] of readCsv(writtenCsv, [
		'lemma',
		'pos',
		'count',
		'per_million',
		'genres_present',
		'n_magazine',
		'n_academic'
	])) {
		const entry = {
			frequency: Number(frequency),
			count: Number(count),
			academic: Number(academic)
		};
		const term = normalizeLearningTerm(lemma);
		written.set(`${pos}:${term}`, entry);
		peakWrittenByTerm.set(term, Math.max(peakWrittenByTerm.get(term) ?? 0, entry.frequency));
		writtenTotal += entry.count;
		academicTotal += entry.academic;
	}
	const spoken = new Map<string, number>();
	for (const [word, , frequency] of readCsv(spokenCsv, ['word', 'count', 'per_million'])) {
		spoken.set(normalizeLearningTerm(word), Number(frequency));
	}
	const conversation = new Map<string, number>();
	const conversationTerms = new Set<string>();
	for (const line of conversationTsv.split(/\r?\n/)) {
		const [, headword, pos, , frequency] = line.split('\t');
		if (CONVERSATION_POS[pos] == null || frequency == null) continue;
		const term = normalizeLearningTerm(headword.replace(/\*$/, ''));
		conversationTerms.add(term);
		conversation.set(`${CONVERSATION_POS[pos]}:${term}`, Number(frequency));
	}
	const academicDefinitions = new Map<string, Set<string>[]>();
	for (const [lemma, definition, pos] of readCsv(academicCsv, [
		'Meanings',
		'English Definition',
		'POS'
	])) {
		if (LIST_POS[pos] == null) continue;
		const word = normalizeLearningTerm(lemma);
		const key = `${LIST_POS[pos]}:${word}`;
		const definitions = academicDefinitions.get(key) ?? [];
		definitions.push(definitionTerms(definition, word));
		academicDefinitions.set(key, definitions);
	}
	if (
		written.size === 0 ||
		spoken.size === 0 ||
		conversation.size === 0 ||
		academicDefinitions.size === 0 ||
		academicTotal <= 0 ||
		writtenTotal <= academicTotal
	) {
		throw new Error('Missing learning-goal frequency or academic vocabulary data.');
	}

	return (voca: VocaSense, hasOtherSenses: boolean): LearningTag[] => {
		const word = normalizeLearningTerm(voca.targetText);
		const key = `${CORPUS_POS[voca.partOfSpeech]}:${word}`;
		const writtenEntry = written.get(key);
		const writtenFrequency = writtenEntry?.frequency ?? 0;
		// BNC attests the part of speech and includes multiword expressions. Use the untagged
		// OANC spoken count only when BNC has no entry and this is the main written POS.
		const spokenFrequency = conversationTerms.has(word)
			? (conversation.get(key) ?? 0)
			: writtenEntry != null && writtenFrequency === peakWrittenByTerm.get(word)
				? (spoken.get(word) ?? 0)
				: 0;
		const definitions = academicDefinitions.get(key) ?? [];
		const glossary = decodeHtmlEntities(voca.targetDefinition);
		const explicitAcademicSense =
			ACADEMIC_EN.test(glossary) || ACADEMIC_KO.test(voca.sourceDefinition);
		const tags: LearningTag[] = [];
		const everyday = (spokenFrequency >= 14 && writtenFrequency >= 8) || spokenFrequency >= 50;
		if (!hasOtherSenses && !explicitAcademicSense) {
			if (everyday) tags.push('everyday');
			if (
				spokenFrequency >= 30 ||
				(spokenFrequency >= 9 && spokenFrequency >= writtenFrequency * 1.2)
			) {
				tags.push('speaking');
			}
			if (writtenFrequency >= 5 && writtenFrequency >= spokenFrequency * 1.4) tags.push('writing');
		}

		const academicCount = writtenEntry?.academic ?? 0;
		const academicFrequency = (academicCount / academicTotal) * 1_000_000;
		const otherWrittenFrequency =
			(((writtenEntry?.count ?? 0) - academicCount) / (writtenTotal - academicTotal)) * 1_000_000;
		const academicSkew =
			academicCount >= 8 &&
			academicFrequency >= Math.max(otherWrittenFrequency, spokenFrequency) * 1.6;
		const terms = definitions.length === 0 ? new Set<string>() : definitionTerms(glossary, word);
		const listMatch = definitions.some((definition) => matchesDefinition(terms, definition));
		const academic =
			(explicitAcademicSense && (academicCount >= 3 || definitions.length > 0)) ||
			(!everyday && academicSkew && (listMatch || (!hasOtherSenses && definitions.length > 0)));
		if (academic) {
			if (writtenFrequency >= 5 && !tags.includes('writing')) tags.push('writing');
			tags.push('academic');
		}
		return tags;
	};
}
