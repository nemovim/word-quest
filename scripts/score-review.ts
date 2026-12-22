import { MAX_UTILITY_SCORE } from '../src/lib/shared/types/general.type.ts';

export type ScoreReview = {
	id: string;
	sourceText: string;
	targetText: string;
	/** 0 when the pair is unsuitable for learning. */
	utilityScore: number;
};

function readUsage(value: unknown, label: string): number {
	if (
		typeof value !== 'number' ||
		(value !== 0 && !(value >= 1 && value <= MAX_UTILITY_SCORE)) ||
		Math.abs(value * 10 - Math.round(value * 10)) > 1e-9
	)
		throw new Error(`${label} must be 0 or 1-${MAX_UTILITY_SCORE} with one decimal.`);
	return value;
}

/** Manual scores follow the decision model's rule: utility is the lower of the two usage scores. */
export function readScoreReviews(content: string): ScoreReview[] {
	const rows: unknown = JSON.parse(content);
	if (!Array.isArray(rows) || rows.length === 0) throw new Error('No reviewed scores found.');
	const ids = new Set<string>();
	return rows.map((row, index) => {
		const { id, sourceText, targetText, koreanUsage, targetUsage } = row ?? {};
		if (typeof id !== 'string' || !/^[0-9a-f]{24}$/.test(id) || ids.has(id))
			throw new Error(`Row ${index + 1} has a missing or duplicate id.`);
		if (typeof sourceText !== 'string' || typeof targetText !== 'string')
			throw new Error(`Row ${index + 1} needs sourceText and targetText.`);
		ids.add(id);
		return {
			id,
			sourceText,
			targetText,
			utilityScore: Math.min(
				readUsage(koreanUsage, `Row ${index + 1} koreanUsage`),
				readUsage(targetUsage, `Row ${index + 1} targetUsage`)
			)
		};
	});
}
