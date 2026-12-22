import { readFile, writeFile } from 'node:fs/promises';

import mongoose from 'mongoose';

import { createLogFile } from './log-file.ts';
import { readScoreReviews } from './score-review.ts';

const USAGE = 'Usage: npm run vocas:review -- <export | apply FILE [--write]>';
const [command, file, flag, ...rest] = process.argv.slice(2);
if (
	rest.length > 0 ||
	!(command === 'export' && file == null) === !(command === 'apply' && file != null) ||
	(flag != null && flag !== '--write')
)
	throw new Error(USAGE);
if (!process.env.MONGO_URI) throw new Error('MONGO_URI is required.');

const reviews = command === 'apply' ? readScoreReviews(await readFile(file, 'utf8')) : [];
await mongoose.connect(process.env.MONGO_URI, { autoIndex: false });

try {
	const collection = mongoose.connection.collection('vocas');

	if (command === 'export') {
		const vocas = await collection
			.find({ scoreEvaluationDeferred: true })
			.project({
				_id: 0,
				id: { $toString: '$_id' },
				sourceText: 1,
				sourceDefinition: 1,
				partOfSpeech: 1,
				targetText: 1,
				targetDefinition: 1,
				koreanUsage: { $literal: null },
				targetUsage: { $literal: null }
			})
			.toArray();
		const path = await createLogFile(
			'voca-scoring',
			'review-export',
			new Date(),
			JSON.stringify(vocas, null, '\t')
		);
		console.log(`보류 단어 ${vocas.length}개: ${path}`);
	} else {
		const ids = reviews.map((review) => new mongoose.Types.ObjectId(review.id));
		const previous = await collection
			.find({ _id: { $in: ids } })
			.project({
				sourceText: 1,
				targetText: 1,
				utilityScore: 1,
				scoreReviewCount: 1,
				scoreEvaluatedAt: 1,
				scoreEvaluationDeferred: 1,
				scoreReviewedManually: 1
			})
			.toArray();
		const previousById = new Map(previous.map((voca) => [String(voca._id), voca]));
		for (const review of reviews) {
			const voca = previousById.get(review.id);
			if (voca?.sourceText !== review.sourceText || voca.targetText !== review.targetText)
				throw new Error(`Changed or missing word: ${review.sourceText} = ${review.targetText}`);
		}
		const counts = new Map<number, number>();
		for (const { utilityScore } of reviews)
			counts.set(Math.floor(utilityScore), (counts.get(Math.floor(utilityScore)) ?? 0) + 1);
		console.log(`검토 단어: ${reviews.length}개`);
		console.log(
			[...counts]
				.sort(([left], [right]) => left - right)
				.map(([score, count]) => `${score}점대=${count}`)
				.join(', ')
		);

		if (flag !== '--write') {
			console.log('Dry run: database not changed. Pass --write to save.');
		} else {
			const backup = await createLogFile('voca-scoring', 'review-backup', new Date());
			await writeFile(backup, JSON.stringify(previous, null, '\t'), 'utf8');
			const scoreEvaluatedAt = new Date();
			const result = await collection.bulkWrite(
				reviews.map(({ id, sourceText, targetText, utilityScore }) => ({
					updateOne: {
						filter: { _id: new mongoose.Types.ObjectId(id), sourceText, targetText },
						update: {
							$set: {
								utilityScore,
								scoreEvaluatedAt,
								scoreEvaluationDeferred: false,
								scoreReviewedManually: true
							}
						}
					}
				}))
			);
			console.log(`저장: ${result.matchedCount}/${reviews.length}개, 이전 값: ${backup}`);
			if (result.matchedCount !== reviews.length) throw new Error('Some words were not saved.');
		}
	}
} finally {
	await mongoose.disconnect();
}
