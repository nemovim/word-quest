import mongoose from 'mongoose';

import { saveGeneratedExamples } from './example-storage.ts';
import { LEARNING_EXAMPLE_ENTRIES } from './learning-goal-examples.ts';
import { MAX_LEVEL, MIN_LEVEL, QUIZ_TEMPLATE_SLOT } from '../src/lib/shared/types/general.type.ts';
import { normalizeEnglishAnswer } from '../src/lib/shared/utils/english-text.util.ts';

import type { VocaCreate } from '../src/lib/shared/types/voca.type.ts';

function renderExample(template: string, answer: string) {
	const parts = template.split(QUIZ_TEMPLATE_SLOT);
	if (parts.length !== 2 || parts.some((part) => part.includes(answer))) {
		throw new Error(`Invalid blank for ${answer} in ${template}`);
	}
	return parts.join(answer);
}

async function main() {
	const args = process.argv.slice(2);
	if (args.some((arg) => arg !== '--write')) {
		throw new Error('Usage: npm run vocas:goal-examples -- [--write]');
	}
	const write = args.includes('--write');
	const entries = LEARNING_EXAMPLE_ENTRIES.map((entry) => {
		const normalizedTargetText = normalizeEnglishAnswer(entry.targetText);
		if (
			entry.difficulty < MIN_LEVEL ||
			entry.difficulty > MAX_LEVEL ||
			entry.examples.length === 0
		) {
			throw new Error(`Invalid vocabulary or examples for ${entry.targetText}`);
		}
		const voca: VocaCreate = {
			originKey: `goal-examples:${normalizedTargetText}`,
			sourceText: entry.sourceText,
			sourceDefinition: entry.sourceDefinition,
			partOfSpeech: entry.partOfSpeech ?? 'noun',
			targetLang: 'en',
			targetText: entry.targetText,
			normalizedTargetText,
			targetDefinition: entry.targetDefinition,
			difficultyLevel: entry.difficulty,
			utilityScore: 3.7,
			scoreReviewCount: 0,
			hasExamples: false,
			goalOnly: true
		};
		return {
			voca,
			examples: entry.examples.map(([korean, english]) => ({
				sourceSentence: renderExample(korean, entry.sourceText),
				sourceAnswer: entry.sourceText,
				targetSentence: renderExample(english, entry.targetText),
				targetAnswer: entry.targetText,
				targetPronunciation: entry.pronunciation
			}))
		};
	});
	if (new Set(entries.map(({ voca }) => voca.originKey)).size !== entries.length) {
		throw new Error('Duplicate learning-goal example entries.');
	}
	const summary = {
		entries: entries.length,
		examplePairs: entries.reduce((count, item) => count + item.examples.length, 0)
	};
	if (!write) {
		console.log({ ...summary, mode: 'dry-run' });
		return;
	}
	const uri = process.env.MONGO_URI?.trim();
	if (!uri) throw new Error('MONGO_URI is required.');
	await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
	try {
		const vocas = mongoose.connection.collection<VocaCreate>('vocas');
		let inserted = 0;
		let skipped = 0;
		let examplesAdded = 0;
		for (const { voca, examples } of entries) {
			const samePair = await vocas.findOne(
				{
					targetLang: voca.targetLang,
					sourceText: voca.sourceText,
					normalizedTargetText: voca.normalizedTargetText,
					originKey: { $ne: voca.originKey }
				},
				{ projection: { _id: 1 } }
			);
			if (samePair != null) {
				skipped += 1;
				continue;
			}
			const result = await vocas.findOneAndUpdate(
				{ originKey: voca.originKey },
				{ $setOnInsert: voca },
				{ upsert: true, returnDocument: 'after', includeResultMetadata: true }
			);
			if (result.value == null) throw new Error(`Could not save ${voca.targetText}.`);
			if (result.lastErrorObject?.updatedExisting === false) inserted += 1;
			const { examples: saved } = await saveGeneratedExamples([result.value], {
				items: [{ index: 0, examples }]
			});
			examplesAdded += saved;
			await vocas.updateOne(
				{ _id: result.value._id },
				{ $set: { hasExamples: true, goalOnly: true } }
			);
		}
		console.log({ ...summary, mode: 'write', inserted, skipped, examplesAdded });
	} finally {
		await mongoose.disconnect();
	}
}

await main();
