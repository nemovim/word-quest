import { describe, expect, it } from 'vitest';

import { buildSpecializedTagClassifier } from '../../scripts/specialized-learning-tags';

const classify = buildSpecializedTagClassifier({
	businessCsv: 'Word,BSL Rank\nstock,1\napple,2',
	toeicCsv: 'Word,TSL Rank\nresume,1\nvacation,2',
	toeicGlossary:
		'<ENTRY><CONCEPT>resume</CONCEPT><DEFINITION>A written document showing work experience and education.</DEFINITION></ENTRY>',
	academicPhrases: 'these findings suggest that\ndo not',
	statisticsGlossary: '<A NAME="confidence"> <a href="interval.htm">confidence interval</a></A>',
	computingGlossary: '<dt><a href="HTML/hashtable.html">hash table</a>'
});

describe('specialized learning goal tags', () => {
	it('adds the business tag only for a supported workplace sense', () => {
		expect(
			classify(
				{
					targetText: 'stock',
					partOfSpeech: 'noun',
					sourceDefinition: '회사의 주식.',
					targetDefinition: 'A share of a company.'
				},
				true
			)
		).toEqual(['business']);
		expect(
			classify(
				{
					targetText: 'stock',
					partOfSpeech: 'noun',
					sourceDefinition: '육수.',
					targetDefinition: 'A liquid made by boiling bones.'
				},
				true
			)
		).toEqual([]);
		expect(
			classify(
				{
					targetText: 'apple',
					partOfSpeech: 'noun',
					sourceDefinition: '과일.',
					targetDefinition: 'A type of fruit.'
				},
				false
			)
		).toEqual([]);
	});

	it('checks TOEIC definitions when more than one sense or part of speech exists', () => {
		expect(
			classify(
				{
					targetText: 'resume',
					partOfSpeech: 'noun',
					sourceDefinition: '이력서.',
					targetDefinition: 'A written document summarizing work experience.'
				},
				true
			)
		).toEqual(['toeic']);
		expect(
			classify(
				{
					targetText: 'resume',
					partOfSpeech: 'verb',
					sourceDefinition: '계속하다.',
					targetDefinition: 'To start doing something again.'
				},
				true
			)
		).toEqual([]);
	});

	it('separates subject terms from generic references to statistics', () => {
		expect(
			classify(
				{
					targetText: 'confidence interval',
					partOfSpeech: 'noun',
					sourceDefinition: '모수를 추정하는 구간.',
					targetDefinition: 'An interval for estimating an unknown population parameter.'
				},
				false
			)
		).toEqual(['statistics', 'academic']);
		expect(
			classify(
				{
					targetText: 'drop',
					partOfSpeech: 'verb',
					sourceDefinition: '가격이나 통계 수치가 내려가다.',
					targetDefinition: 'For a price or statistical value to decrease.'
				},
				false
			)
		).toEqual([]);
		expect(
			classify(
				{
					targetText: 'hash table',
					partOfSpeech: 'noun',
					sourceDefinition: '키로 값을 찾는 자료구조.',
					targetDefinition: 'A data structure that maps keys to values.'
				},
				false
			)
		).toEqual(['computing']);
	});

	it('requires an academic use for a phrase found in articles', () => {
		expect(
			classify(
				{
					targetText: 'these findings suggest that',
					partOfSpeech: 'verb',
					sourceDefinition: '논문에서 관측 결과의 해석을 제시하는 표현.',
					targetDefinition: 'In academic writing, a way to introduce an interpretation.'
				},
				false
			)
		).toEqual(['writing', 'academic']);
		expect(
			classify(
				{
					targetText: 'do not',
					partOfSpeech: 'verb',
					sourceDefinition: '행동을 하지 않다.',
					targetDefinition: 'Not to do something.'
				},
				false
			)
		).toEqual([]);
	});
});
