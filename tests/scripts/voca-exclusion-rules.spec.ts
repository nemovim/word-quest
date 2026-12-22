import { describe, expect, it } from 'vitest';

import {
	classifyQuizExclusion,
	editDistance,
	koreanActiveVerb,
	deinflectionCandidates,
	isKnownEnglishToken,
	isRareWord,
	participleBaseCandidates,
	romanizeHangul,
	type ExclusionContext
} from '../../scripts/voca-exclusion-rules';

const ENGLISH = new Set([
	'algorithm',
	'hall',
	'river',
	'approve',
	'expect',
	'sing',
	'yi',
	'mountain',
	'palace',
	'room',
	'quickly',
	'clear',
	'water',
	'be',
	'supplied',
	'human',
	'being',
	'overwhelm',
	'worry',
	'become',
	'start',
	'semester',
	'cloudy',
	'school',
	'study',
	'board',
	'white',
	'careless',
	'debut',
	'dissertation'
]);
const LEARNABLE_ADJECTIVES = new Set(['clear', 'pale']);
const LEARNABLE_VERB_PAIRS = new Set([
	'승인하다:approve',
	'연구하다:study',
	'중단하다:stop',
	'개정하다:revise',
	'존경하다:respect',
	'급수하다:supply',
	'예정하다:schedule',
	'기대하다:expect'
]);
const IRREGULAR: Record<string, string[]> = { sung: ['sing'] };

const context: ExclusionContext = {
	isEnglishWord: (token) => ENGLISH.has(token),
	isLearnableVerbPair: (sourceText, lemma) => LEARNABLE_VERB_PAIRS.has(`${sourceText}:${lemma}`),
	isLearnableAdjective: (lemma) => LEARNABLE_ADJECTIVES.has(lemma),
	irregularVerbLemmas: (form) => IRREGULAR[form] ?? []
};

const classify = (sourceText: string, target: string) =>
	classifyQuizExclusion({ sourceText, target }, context);

describe('romanizeHangul', () => {
	it('romanizes syllables and skips non-Hangul characters', () => {
		expect(romanizeHangul('구절판')).toBe('gujeolpan');
		expect(romanizeHangul('대웅전 A')).toBe('daeungjeon');
	});

	it('computes edit distance', () => {
		expect(editDistance('misutgaru', 'misugaru')).toBe(1);
		expect(editDistance('', 'abc')).toBe(3);
	});
});

describe('classifyQuizExclusion', () => {
	it('excludes bare jamo sources', () => {
		expect(classify('ㄲ', 'kk')).toBe('jamo');
		expect(classify('ㅏ', 'a')).toBe('jamo');
	});

	it('excludes romanized Korean-only words, including near spellings and suffixes', () => {
		expect(classify('구절판', 'gujeolpan')).toBe('romanized');
		expect(classify('미숫가루', 'misugaru')).toBe('romanized');
		expect(classify('대웅전', 'dae-ungjeon hall')).toBe('romanized');
	});

	it('keeps English loanwords and real translations', () => {
		expect(classify('알고리듬', 'algorithm')).toBeNull();
		expect(classify('강', 'river')).toBeNull();
	});

	it('excludes "being" nominalizations', () => {
		expect(classify('희극성', 'being comical')).toBe('being-phrase');
		expect(classify('존재', 'being')).toBeNull();
		expect(classify('인간', 'human being')).toBeNull();
	});

	it('excludes passives only when the active pair is learnable', () => {
		expect(classify('승인되다', 'be approved')).toBe('passive-derived');
		expect(classify('존경받다', 'be respected')).toBe('passive-derived');
		expect(classify('연구되다', 'be studied')).toBe('passive-derived');
		expect(classify('중단되다', 'be stopped')).toBe('passive-derived');
		expect(classify('개정되다', 'be revised')).toBe('passive-derived');
		expect(classify('압도되다', 'be overwhelmed')).toBeNull();
		expect(classify('부주의하다', 'be careless')).toBeNull();
		expect(classify('승인되다', 'be approved by')).toBeNull();
	});

	it('keeps passives whose active forms are learnable only in separate vocas', () => {
		expect(classify('예정되다', 'be expected')).toBeNull();
		expect(classify('기대되다', 'be expected')).toBe('passive-derived');
	});

	it('keeps passives whose Korean source is not a derived passive', () => {
		expect(classify('걱정하다', 'be worried')).toBeNull();
		expect(classify('불리다', 'be sung')).toBeNull();
		expect(classify('가결되다', 'be approved')).toBeNull();
		expect(classify('되다', 'be approved')).toBeNull();
	});
});

describe('additional exclusion rules', () => {
	it('excludes romanized names followed by an English common noun', () => {
		expect(classify('태백산', 'taebaeksan mountain')).toBe('romanized');
		expect(classify('경복궁', 'gyeongbokgung palace')).toBe('romanized');
		expect(classify('다다미방', 'tatami room')).toBe('romanized');
		expect(classify('강', 'river')).toBeNull();
		expect(classify('산골', 'mountain hall')).toBeNull();
	});

	it('excludes made-up -ly adverbs but keeps dictionary adverbs', () => {
		expect(classify('가물가물', 'flickeringly')).toBe('invented-adverb');
		expect(classify('빨리', 'quickly')).toBeNull();
	});

	it('excludes become + learnable adjective only for Korean X지다', () => {
		expect(classify('맑아지다', 'become clear')).toBe('become-adjective');
		expect(classify('맑다', 'become clear')).toBeNull();
		expect(classify('새파래지다', 'turn pale')).toBeNull();
		expect(classify('흐려지다', 'become cloudy')).toBeNull();
	});

	it('ignores parenthetical context before applying the rules', () => {
		expect(classify('급수되다', '(water) be supplied')).toBe('passive-derived');
		expect(classify('개학하다', '(school) start a new semester')).toBeNull();
	});
});

describe('rare-word rule', () => {
	it('excludes words no dictionary lists', () => {
		expect(classify('뜸', 'moxibustion')).toBe('rare-word');
		expect(isRareWord('photosensitization reaction', context)).toBe(true);
	});

	it('keeps inflections, compounds, acronyms, short words and accented words', () => {
		expect(isRareWord('dissertations', context)).toBe(false);
		expect(isRareWord('whiteboard', context)).toBe(false);
		expect(isRareWord('TOEFL', context)).toBe(false);
		expect(isRareWord('erm', context)).toBe(false);
		expect(isRareWord('début', context)).toBe(false);
		expect(isRareWord('kendo', context)).toBe(false);
	});

	it('lists regular base-form candidates', () => {
		expect(deinflectionCandidates('studies')).toContain('study');
		expect(deinflectionCandidates('stopped')).toContain('stop');
		expect(deinflectionCandidates('making')).toContain('make');
		expect(isKnownEnglishToken('boards', context)).toBe(true);
	});
});

describe('koreanActiveVerb', () => {
	it('maps derived passives to their 하다 form', () => {
		expect(koreanActiveVerb('승인되다')).toBe('승인하다');
		expect(koreanActiveVerb('존경받다')).toBe('존경하다');
		expect(koreanActiveVerb('무시당하다')).toBe('무시하다');
		expect(koreanActiveVerb('걱정하다')).toBeNull();
		expect(koreanActiveVerb('되다')).toBeNull();
	});
});

describe('participleBaseCandidates', () => {
	it('covers regular spelling patterns and irregular forms', () => {
		expect(participleBaseCandidates('studied', context)).toContain('study');
		expect(participleBaseCandidates('stopped', context)).toContain('stop');
		expect(participleBaseCandidates('revised', context)).toContain('revise');
		expect(participleBaseCandidates('sung', context)).toEqual(['sing']);
	});
});
