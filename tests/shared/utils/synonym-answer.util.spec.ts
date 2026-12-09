import { describe, expect, it } from 'vitest';

import {
	findSynonymCandidate,
	matchesSynonymCandidate,
	splitSynonymTexts
} from '$lib/shared/utils/synonym-answer.util';

describe('synonym-answer.util', () => {
	it('splits stored alternatives and drops parenthetical context', () => {
		expect(splitSynonymTexts('insignificant;nonessential')).toEqual([
			'insignificant',
			'nonessential'
		]);
		expect(splitSynonymTexts('(water) Be Supplied')).toEqual(['be supplied']);
	});

	it('matches regular and be/have/do inflections word by word', () => {
		expect(matchesSynonymCandidate('authorized', 'authorize')).toBe(true);
		expect(matchesSynonymCandidate('was flooded', 'be flooded')).toBe(true);
		expect(matchesSynonymCandidate('studies', 'study')).toBe(true);
		expect(matchesSynonymCandidate('authorize it', 'authorize')).toBe(false);
		expect(matchesSynonymCandidate('author', 'authorize')).toBe(false);
	});

	it('skips forms of the required word itself', () => {
		expect(findSynonymCandidate('approves', ['authorize'], ['approve', 'approved'])).toBeNull();
		expect(findSynonymCandidate('worry', ['worry', 'concerned'], ['worried'])).toBeNull();
		expect(findSynonymCandidate('authorized', ['authorize'], ['approve', 'approved'])).toBe(
			'authorize'
		);
		expect(findSynonymCandidate('sanctioned', ['authorize'], ['approve'])).toBeNull();
	});

	it.each([
		['rose', 'rise'],
		['went up', 'go up'],
		['came back', 'come back'],
		['spoke to', 'speak to'],
		['got better', 'get better']
	])('matches %s to the irregular candidate %s', (answer, candidate) => {
		expect(matchesSynonymCandidate(answer, candidate)).toBe(true);
	});

	it('keeps the particle when matching an irregular phrasal verb', () => {
		expect(matchesSynonymCandidate('went down', 'go up')).toBe(false);
		expect(matchesSynonymCandidate('went', 'go up')).toBe(false);
	});
});
