import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';

import mongoose from 'mongoose';

import { createLogFile } from './log-file.ts';
import {
	lookupSynonyms,
	normalizeLemma,
	parseWordnetXml,
	toWordnetPos
} from './wordnet-synonyms.ts';
import { decodeHtmlEntities } from '../src/lib/shared/utils/html-entity.util.ts';

const DEFAULT_WORDNET_PATH = 'dict/wordnet/english-wordnet-2025.xml.gz';
const WRITE_BATCH_SIZE = 1000;
const SAMPLE_SIZE = 40;
const MIN_QUIZ_UTILITY_SCORE = 2;

type VocaRow = {
	_id: mongoose.Types.ObjectId;
	sourceText: string;
	partOfSpeech: string;
	targetText: string;
	utilityScore?: number | null;
	scoreEvaluationDeferred?: boolean;
};

type Bucket = {
	total: number;
	wordnetPos: number;
	found: number;
	withSynonyms: number;
	synonymCountSum: number;
	maxSynonyms: number;
	withSiblings: number;
	siblingsCoveredByWordnet: number;
	siblingPairs: number;
};

function emptyBucket(): Bucket {
	return {
		total: 0,
		wordnetPos: 0,
		found: 0,
		withSynonyms: 0,
		synonymCountSum: 0,
		maxSynonyms: 0,
		withSiblings: 0,
		siblingsCoveredByWordnet: 0,
		siblingPairs: 0
	};
}

function readOptions(args: string[]) {
	let write = false;
	let wordnetPath = DEFAULT_WORDNET_PATH;
	for (const arg of args) {
		if (arg === '--write') write = true;
		else if (arg.startsWith('--wordnet=')) wordnetPath = arg.slice('--wordnet='.length);
		else throw new Error('Usage: npm run vocas:synonyms -- [--write] [--wordnet=<path.xml.gz>]');
	}
	return { write, wordnetPath: resolve(wordnetPath) };
}

function percent(part: number, total: number): string {
	return total === 0 ? '0.0%' : `${((part / total) * 100).toFixed(1)}%`;
}

function summarize(bucket: Bucket) {
	return {
		total: bucket.total,
		wordnetPos: bucket.wordnetPos,
		foundInWordnet: `${bucket.found} (${percent(bucket.found, bucket.wordnetPos)} of nouns/verbs/adjectives/adverbs)`,
		withSynonyms: `${bucket.withSynonyms} (${percent(bucket.withSynonyms, bucket.total)} of all)`,
		avgSynonymsWhenAny:
			bucket.withSynonyms === 0 ? 0 : +(bucket.synonymCountSum / bucket.withSynonyms).toFixed(1),
		maxSynonyms: bucket.maxSynonyms,
		withSiblings: `${bucket.withSiblings} (${percent(bucket.withSiblings, bucket.total)} of all)`,
		siblingPairsAlsoInWordnet: `${bucket.siblingsCoveredByWordnet} / ${bucket.siblingPairs} (${percent(bucket.siblingsCoveredByWordnet, bucket.siblingPairs)})`
	};
}

async function main() {
	const options = readOptions(process.argv.slice(2));
	const startedAt = new Date();
	const uri = process.env.MONGO_URI?.trim();
	if (!uri) throw new Error('MONGO_URI is required.');

	console.log(`Reading ${options.wordnetPath}`);
	const index = parseWordnetXml(gunzipSync(await readFile(options.wordnetPath)).toString('utf8'));
	console.log(
		`WordNet entries indexed: ${index.entriesByKey.size}, synsets: ${index.membersBySynset.size}`
	);

	await mongoose.connect(uri);
	try {
		const vocas = mongoose.connection.collection<VocaRow>('vocas');
		const rows = await vocas
			.find(
				{ targetLang: 'en' },
				{
					projection: {
						sourceText: 1,
						partOfSpeech: 1,
						targetText: 1,
						utilityScore: 1,
						scoreEvaluationDeferred: 1
					}
				}
			)
			.toArray();
		console.log(`English vocas: ${rows.length}`);

		// Registered vocas sharing the same Korean source word ("siblings").
		const targetsBySource = new Map<string, Set<string>>();
		for (const row of rows) {
			const target = normalizeLemma(decodeHtmlEntities(row.targetText));
			const set = targetsBySource.get(row.sourceText) ?? new Set<string>();
			set.add(target);
			targetsBySource.set(row.sourceText, set);
		}

		const all = emptyBucket();
		const quiz = emptyBucket();
		const byPos = new Map<string, Bucket>();
		const unmatchedSingle: string[] = [];
		const unmatchedMulti: string[] = [];
		const examples: Array<{ target: string; pos: string; synonyms: string[] }> = [];
		const updates: mongoose.mongo.AnyBulkWriteOperation<VocaRow>[] = [];
		let written = 0;

		const flush = async () => {
			if (!options.write || updates.length === 0) return;
			const batch = updates.splice(0);
			await vocas.bulkWrite(batch, { ordered: false });
			written += batch.length;
		};

		for (const row of rows) {
			const target = normalizeLemma(decodeHtmlEntities(row.targetText));
			const lookup = lookupSynonyms(index, target, row.partOfSpeech);
			const siblings = [...(targetsBySource.get(row.sourceText) ?? [])].filter(
				(sibling) => sibling !== target
			);
			const synonymSet = new Set(lookup.lemmas);
			const isQuizEligible =
				(row.utilityScore ?? 0) >= MIN_QUIZ_UTILITY_SCORE && row.scoreEvaluationDeferred !== true;
			const posBucket = byPos.get(row.partOfSpeech) ?? emptyBucket();
			byPos.set(row.partOfSpeech, posBucket);

			for (const bucket of isQuizEligible ? [all, quiz, posBucket] : [all, posBucket]) {
				bucket.total += 1;
				if (toWordnetPos(row.partOfSpeech) != null) bucket.wordnetPos += 1;
				if (lookup.found) bucket.found += 1;
				if (lookup.lemmas.length > 0) {
					bucket.withSynonyms += 1;
					bucket.synonymCountSum += lookup.lemmas.length;
					bucket.maxSynonyms = Math.max(bucket.maxSynonyms, lookup.lemmas.length);
				}
				if (siblings.length > 0) {
					bucket.withSiblings += 1;
					bucket.siblingPairs += siblings.length;
					bucket.siblingsCoveredByWordnet += siblings.filter((s) => synonymSet.has(s)).length;
				}
			}

			if (!lookup.found && toWordnetPos(row.partOfSpeech) != null) {
				const list = target.includes(' ') ? unmatchedMulti : unmatchedSingle;
				if (list.length < SAMPLE_SIZE) list.push(`${target} (${row.partOfSpeech})`);
			}
			if (lookup.lemmas.length > 0 && isQuizEligible && examples.length < SAMPLE_SIZE) {
				examples.push({ target, pos: row.partOfSpeech, synonyms: lookup.lemmas.slice(0, 15) });
			}

			updates.push({
				updateOne: {
					filter: { _id: row._id },
					update: { $set: { synonymTexts: lookup.texts, synonymsUpdatedAt: startedAt } }
				}
			});
			if (updates.length >= WRITE_BATCH_SIZE) await flush();
		}
		await flush();

		const report = {
			startedAt: startedAt.toISOString(),
			wordnet: options.wordnetPath,
			mode: options.write ? 'write' : 'dry-run',
			written,
			all: summarize(all),
			quizEligible: summarize(quiz),
			byPartOfSpeech: Object.fromEntries(
				[...byPos].map(([pos, bucket]) => [pos, summarize(bucket)])
			),
			sampleSynonyms: examples,
			sampleUnmatchedSingleWord: unmatchedSingle,
			sampleUnmatchedMultiWord: unmatchedMulti
		};
		const logPath = await createLogFile('synonym-extraction', 'synonyms', startedAt);
		await writeFile(logPath, `${JSON.stringify(report, null, '\t')}\n`, 'utf8');

		console.log(JSON.stringify({ all: report.all, quizEligible: report.quizEligible }, null, 2));
		console.log(
			options.write
				? `Updated ${written} vocas.`
				: 'Dry run: database not changed. Pass --write to save.'
		);
		console.log(`Report: ${logPath}`);
	} finally {
		await mongoose.disconnect();
	}
}

await main();
