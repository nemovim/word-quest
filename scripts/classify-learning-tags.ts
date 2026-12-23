import { readFile } from 'node:fs/promises';

import mongoose from 'mongoose';

import { readLearningTagReviews } from './learning-tag-review.ts';
import { createLogFile } from './log-file.ts';
import { MIN_RECOMMENDED_UTILITY_SCORE } from '../src/lib/shared/types/general.type.ts';
import { LEARNING_TAGS } from '../src/lib/shared/types/learning-goal.type.ts';

const USAGE = 'Usage: npm run vocas:tags -- <export | apply FILE [--write]>';
const WRITE_BATCH_SIZE = 1000;
const [command, file, flag, ...rest] = process.argv.slice(2);
if (
	rest.length > 0 ||
	!(command === 'export' && file == null) === !(command === 'apply' && file != null) ||
	(flag != null && flag !== '--write')
)
	throw new Error(USAGE);
if (!process.env.MONGO_URI) throw new Error('MONGO_URI is required.');

const reviews = command === 'apply' ? readLearningTagReviews(await readFile(file, 'utf8')) : [];

await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10_000 });
try {
	const collection = mongoose.connection.collection('vocas');

	if (command === 'export') {
		const withExamples = new Set(
			await mongoose.connection
				.collection('quizcards')
				.distinct('vocaId', { 'examples.0': { $exists: true } })
		);
		const vocas = await collection
			.find({
				targetLang: 'en',
				learningTags: { $exists: false },
				utilityScore: { $gte: MIN_RECOMMENDED_UTILITY_SCORE },
				scoreEvaluationDeferred: { $ne: true },
				quizExcludedByReportId: null,
				quizExclusionRule: null
			})
			.project({
				_id: 0,
				id: { $toString: '$_id' },
				sourceText: 1,
				sourceDefinition: 1,
				partOfSpeech: 1,
				targetText: 1,
				targetDefinition: 1,
				learningTags: { $literal: null }
			})
			.toArray();
		const unjudged = vocas.filter(({ id }) => withExamples.has(id));
		const path = await createLogFile(
			'learning-tags',
			'export',
			new Date(),
			JSON.stringify(unjudged, null, '\t')
		);
		console.log(`분류할 단어 ${unjudged.length}개: ${path}`);
	} else {
		const previous = await collection
			.find({ _id: { $in: reviews.map(({ id }) => new mongoose.Types.ObjectId(id)) } })
			.project({ sourceText: 1, targetText: 1, learningTags: 1 })
			.toArray();
		const previousById = new Map(previous.map((voca) => [String(voca._id), voca]));
		for (const review of reviews) {
			const voca = previousById.get(review.id);
			if (voca?.sourceText !== review.sourceText || voca.targetText !== review.targetText)
				throw new Error(`Changed or missing word: ${review.sourceText} = ${review.targetText}`);
		}
		console.log(`분류한 단어: ${reviews.length}개`);
		for (const tag of LEARNING_TAGS)
			console.log(
				`${tag}: ${reviews.filter(({ learningTags }) => learningTags.includes(tag)).length}`
			);

		if (flag !== '--write') {
			console.log('Dry run: database not changed. Pass --write to save.');
		} else {
			const backup = await createLogFile(
				'learning-tags',
				'backup',
				new Date(),
				JSON.stringify(previous, null, '\t')
			);
			let saved = 0;
			for (let start = 0; start < reviews.length; start += WRITE_BATCH_SIZE) {
				const result = await collection.bulkWrite(
					reviews
						.slice(start, start + WRITE_BATCH_SIZE)
						.map(({ id, sourceText, targetText, learningTags }) => ({
							updateOne: {
								filter: { _id: new mongoose.Types.ObjectId(id), sourceText, targetText },
								update: { $set: { learningTags } }
							}
						})),
					{ ordered: false }
				);
				saved += result.matchedCount;
			}
			console.log(`저장: ${saved}/${reviews.length}개, 이전 값: ${backup}`);
			if (saved !== reviews.length) throw new Error('Some words were not saved.');
		}
	}
} finally {
	await mongoose.disconnect();
}
