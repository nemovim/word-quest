// Cheap pre-filter for synonym answers. Only answers that match a candidate here are sent
// to the AI judge, which decides whether the word fits the example sentence.

import {
	deinflectionCandidates,
	normalizeEnglishAnswer
} from '$lib/shared/utils/english-text.util';

const IRREGULAR_BASES: Record<string, string> = {
	am: 'be',
	is: 'be',
	are: 'be',
	was: 'be',
	were: 'be',
	been: 'be',
	being: 'be',
	has: 'have',
	had: 'have',
	having: 'have',
	does: 'do',
	did: 'do',
	done: 'do',
	doing: 'do',
	came: 'come',
	got: 'get',
	gotten: 'get',
	rose: 'rise',
	risen: 'rise',
	spoke: 'speak',
	spoken: 'speak',
	went: 'go',
	gone: 'go'
};

/**
 * Comparable forms of a stored English target or synonym: parenthetical context dropped and
 * alternatives split ("(water) be supplied" → "be supplied", "insignificant;nonessential").
 */
export function splitSynonymTexts(text: string): string[] {
	return text
		.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
		.split(/[;,]/)
		.map((part) => normalizeEnglishAnswer(part))
		.filter((part) => part !== '');
}

function tokenBases(token: string): Set<string> {
	const bases = new Set([token, ...deinflectionCandidates(token)]);
	const irregular = IRREGULAR_BASES[token];
	if (irregular) bases.add(irregular);
	return bases;
}

/** The answer is the candidate itself or an inflection of it, word by word. */
export function matchesSynonymCandidate(normalizedAnswer: string, candidate: string): boolean {
	const answerTokens = normalizedAnswer.split(' ');
	const candidateTokens = candidate.split(' ');
	return (
		answerTokens.length === candidateTokens.length &&
		answerTokens.every((token, index) => tokenBases(token).has(candidateTokens[index]))
	);
}

/**
 * Returns the synonym the answer is a form of, or null. `ownTargets` are the voca's own
 * spellings: another form of the required word is a form error, not a synonym.
 */
export function findSynonymCandidate(
	normalizedAnswer: string,
	synonymTexts: string[],
	ownTargets: string[]
): string | null {
	const own = ownTargets.flatMap(splitSynonymTexts);
	// Either side may be the inflected one: approves/approve, worry/worried.
	const isOwnForm = own.some(
		(target) =>
			matchesSynonymCandidate(normalizedAnswer, target) ||
			matchesSynonymCandidate(target, normalizedAnswer)
	);
	if (isOwnForm) return null;
	return (
		synonymTexts
			.flatMap(splitSynonymTexts)
			.find(
				(candidate) =>
					!own.includes(candidate) && matchesSynonymCandidate(normalizedAnswer, candidate)
			) ?? null
	);
}
