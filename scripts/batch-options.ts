import mongoose from 'mongoose';

import { MIN_RECOMMENDED_UTILITY_SCORE } from '../src/lib/shared/types/general.type.ts';

export type ScoreMode = 'all' | 'missing' | 'zero';
export type ExampleMode = 'missing' | 'existing' | 'all';

function parseOptions(args: string[], allowed: string[]) {
	const positional: string[] = [];
	const options: Record<string, string> = {};
	for (let i = 0; i < args.length; i++) {
		const arg = args[i];
		if (!arg.startsWith('--')) {
			positional.push(arg);
			continue;
		}
		const [name, inline] = arg.slice(2).split('=', 2);
		if (!allowed.includes(name) || options[name] != null)
			throw new Error(`Unknown or duplicate option: --${name}`);
		const value = inline ?? args[++i];
		if (!value || value.startsWith('--')) throw new Error(`--${name} requires a value.`);
		options[name] = value;
	}
	return { positional, options };
}

function readLimit(raw?: string): number | undefined {
	if (raw == null) return undefined;
	if (!/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(Number(raw)))
		throw new Error('--limit must be a positive integer.');
	return Number(raw);
}

export function nextBatchSize(
	limit: number | undefined,
	attempted: number,
	maxBatchSize: number
): number {
	return Math.max(0, Math.min(maxBatchSize, limit == null ? maxBatchSize : limit - attempted));
}

export function readScoringOptions(args: string[]) {
	const { positional, options } = parseOptions(args, ['limit', 'resume-since']);
	const mode = positional[0];
	const positionalResume =
		positional.length === 3 && positional[1] === 'resume' ? positional[2] : undefined;
	if (
		(positional.length !== 1 && !positionalResume) ||
		(mode !== 'all' && mode !== 'missing' && mode !== 'zero') ||
		(positionalResume && options['resume-since'])
	)
		throw new Error(
			'Usage: npm run vocas:score -- <all|missing|zero> [resume UTC_TIMESTAMP] [--limit=N]'
		);
	const resumeTime = positionalResume ?? options['resume-since'];
	if (resumeTime) {
		if (
			mode !== 'all' ||
			!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(resumeTime) ||
			Number.isNaN(Date.parse(resumeTime))
		)
			throw new Error('--resume-since requires all mode and a UTC ISO timestamp.');
		return {
			mode: mode as ScoreMode,
			limit: readLimit(options.limit),
			resumeSince: new Date(resumeTime)
		};
	}
	return { mode: mode as ScoreMode, limit: readLimit(options.limit) };
}

export function readExampleOptions(args: string[]) {
	const { positional, options } = parseOptions(args, ['limit', 'examples']);
	if (positional[0] === 'resume') {
		if (positional.length !== 2 || options.examples != null)
			throw new Error('Usage: npm run vocas:examples -- resume <checkpoint> [--limit=N]');
		return {
			resumePath: positional[1],
			...(options.limit ? { limit: readLimit(options.limit) } : {})
		};
	}
	if (positional.length > 1 || (positional.length > 0 && options.examples != null))
		throw new Error('Usage: npm run vocas:examples -- <missing|existing|all> [--limit=N]');
	const mode = positional[0] ?? options.examples;
	if (mode !== 'missing' && mode !== 'existing' && mode !== 'all')
		throw new Error('--examples must be missing, existing, or all.');
	return { mode: mode as ExampleMode, limit: readLimit(options.limit) };
}

export function scoreFilter(mode: ScoreMode) {
	const unlocked = { scoreReviewedManually: { $ne: true } };
	if (mode === 'all') return unlocked;
	// The model repeats the same answer for deferred words, so they wait for a manual review instead.
	const pending = { ...unlocked, scoreEvaluationDeferred: { $ne: true } };
	return mode === 'zero'
		? { ...pending, utilityScore: 0, scoreReviewCount: { $ne: 2 } }
		: { ...pending, $or: [{ difficultyLevel: null }, { utilityScore: null }] };
}

export function examplePipeline(
	mode: ExampleMode,
	limit?: number,
	cursor?: { utilityScore: number; id: mongoose.Types.ObjectId }
): mongoose.PipelineStage[] {
	return [
		{
			$match: {
				difficultyLevel: { $type: 'number', $gte: 1, $lte: 10 },
				utilityScore: { $type: 'number', $gte: MIN_RECOMMENDED_UTILITY_SCORE, $lte: 5 },
				scoreEvaluationDeferred: { $ne: true },
				quizExcludedByReportId: { $exists: false },
				quizExclusionRule: { $exists: false },
				...(cursor
					? {
							$or: [
								{ utilityScore: { $type: 'number', $gte: 0, $lt: cursor.utilityScore } },
								{ utilityScore: cursor.utilityScore, _id: { $gt: cursor.id } }
							]
						}
					: {})
			}
		},
		{ $project: { _id: 1, utilityScore: 1 } },
		{ $sort: { utilityScore: -1, _id: 1 } },
		...(mode === 'all'
			? []
			: [
					{
						$lookup: {
							from: 'quizcards',
							let: { vocaId: { $toString: '$_id' } },
							pipeline: [
								{
									$match: {
										'examples.0': { $exists: true },
										$expr: { $eq: ['$vocaId', '$$vocaId'] }
									}
								},
								{ $limit: 1 }
							],
							as: 'quizCardsWithExamples'
						}
					}
				]),
		...(mode === 'all'
			? []
			: [{ $match: { quizCardsWithExamples: mode === 'missing' ? { $eq: [] } : { $ne: [] } } }]),
		...(limit == null ? [] : [{ $limit: limit }]),
		{ $lookup: { from: 'vocas', localField: '_id', foreignField: '_id', as: 'selectedVoca' } },
		{ $unwind: '$selectedVoca' },
		{ $replaceRoot: { newRoot: '$selectedVoca' } },
		{
			$project: {
				originKey: 1,
				sourceText: 1,
				sourceDefinition: 1,
				partOfSpeech: 1,
				targetLang: 1,
				targetText: 1,
				targetDefinition: 1,
				utilityScore: 1
			}
		}
	];
}
