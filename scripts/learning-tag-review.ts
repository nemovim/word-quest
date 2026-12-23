import { LEARNING_TAGS } from '../src/lib/shared/types/learning-goal.type.ts';

import type { LearningTag } from '../src/lib/shared/types/learning-goal.type.ts';

export type LearningTagReview = {
	id: string;
	sourceText: string;
	targetText: string;
	/** Empty when the word suits no goal in particular. */
	learningTags: LearningTag[];
};

export function readLearningTagReviews(content: string): LearningTagReview[] {
	const rows: unknown = JSON.parse(content);
	if (!Array.isArray(rows) || rows.length === 0) throw new Error('No reviewed tags found.');
	const ids = new Set<string>();
	return rows.map((row, index) => {
		const { id, sourceText, targetText, learningTags } = row ?? {};
		if (typeof id !== 'string' || !/^[0-9a-f]{24}$/.test(id) || ids.has(id))
			throw new Error(`Row ${index + 1} has a missing or duplicate id.`);
		if (typeof sourceText !== 'string' || typeof targetText !== 'string')
			throw new Error(`Row ${index + 1} needs sourceText and targetText.`);
		if (!Array.isArray(learningTags) || learningTags.some((tag) => !LEARNING_TAGS.includes(tag)))
			throw new Error(`Row ${index + 1} needs learningTags from: ${LEARNING_TAGS.join(', ')}.`);
		ids.add(id);
		return {
			id,
			sourceText,
			targetText,
			learningTags: LEARNING_TAGS.filter((tag) => learningTags.includes(tag))
		};
	});
}
