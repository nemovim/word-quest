import { describe, expect, it } from 'vitest';

import { buildLearningTagClassifier } from '../../scripts/learning-tag-rules';

const classify = buildLearningTagClassifier(
	[
		'lemma,pos,count,per_million,genres_present,n_magazine,n_academic',
		'paper,NOUN,200,50,4,55,35',
		'mine,NOUN,30,7.5,2,20,0',
		'coefficient,NOUN,30,7.5,3,10,20',
		'windmill,NOUN,33,8.25,2,0,17',
		'dog,NOUN,400,100,5,100,8',
		'other,NOUN,4000000,1000000,6,1000000,600000'
	].join('\n'),
	'word,count,per_million\npaper,100,30\nmine,400,120\ndog,500,150',
	'Meanings,English Definition,POS\ncoefficient,"a number, written before a variable",n',
	[
		'\tWord\tPoS\t\tFrCo\tRa\tDiDe\t\tLogLike\tFrTO\tRa\tDiCG',
		'\tmine\tPron\t:\t344\t4\t0.95\t+\t1127.9\t63\t6\t0.93',
		'\tof course\tAdv\t:\t288\t4\t0.9\t-\t0\t717\t6\t0.92'
	].join('\n')
);

describe('learning goal tags', () => {
	it('separates the academic sense of a polysemous English word', () => {
		const paper = { targetText: 'paper', partOfSpeech: 'noun', sourceDefinition: '' } as const;
		expect(
			classify({ ...paper, targetDefinition: 'A sheet made out of wood pulp.' }, true)
		).toEqual([]);
		expect(
			classify(
				{ ...paper, targetDefinition: 'An article presenting results of academic research.' },
				true
			)
		).toEqual(['writing', 'academic']);
	});

	it('does not treat frequently spoken pronouns as evidence for their noun homographs', () => {
		expect(
			classify(
				{
					targetText: 'mine',
					partOfSpeech: 'noun',
					sourceDefinition: '',
					targetDefinition: 'An excavation for ores.'
				},
				false
			)
		).toEqual(['writing']);
	});

	it('allows a conversation phrase to be both everyday and speaking vocabulary', () => {
		expect(
			classify(
				{
					targetText: 'Of   course',
					partOfSpeech: 'adverb',
					sourceDefinition: '',
					targetDefinition: 'Naturally or certainly.'
				},
				false
			)
		).toEqual(['everyday', 'speaking']);
	});

	it('matches a quoted academic definition to the right ambiguous sense', () => {
		expect(
			classify(
				{
					targetText: 'coefficient',
					partOfSpeech: 'noun',
					sourceDefinition: '',
					targetDefinition: 'A constant number before a variable.'
				},
				true
			)
		).toEqual(['writing', 'academic']);
	});

	it('requires corroborating evidence for a term frequent in a small academic corpus', () => {
		expect(
			classify(
				{
					targetText: 'windmill',
					partOfSpeech: 'noun',
					sourceDefinition: '',
					targetDefinition: 'A device powered by wind-spun blades.'
				},
				false
			)
		).toEqual(['writing']);
	});
});
