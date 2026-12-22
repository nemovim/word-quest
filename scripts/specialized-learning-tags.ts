import {
	definitionTerms,
	matchesDefinition,
	normalizeLearningTerm,
	readCsv,
	type VocaSense
} from './learning-tag-rules.ts';
import { decodeHtmlEntities } from '../src/lib/shared/utils/html-entity.util.ts';

import type { LearningTag } from '../src/lib/shared/types/learning-goal.type.ts';

const BUSINESS_EN =
	/\b(?:compan(?:y|ies)|employers?|employees?|workplaces?|workforce|business(?:es|people)?|customers?|clients?|hiring|job (?:applicant|application|candidate|interview|offer|opening)|payroll|salar(?:y|ies)|invoices?|suppliers?|shareholders?|corporations?|retail(?:ers?)?|corporate|accounting|bookkeeping|inventory|commercial contract)\b/i;
const BUSINESS_KO =
	/회사|직장|직원|거래처|고용|채용|구직|업무|근무|사업체|기업|고객|회계|급여|연봉|상거래|납품|청구서|주주/;
const STATISTICS_EN =
	/\b(?:statistic(?:s|al|ally)|probability distribution|variance|regression (?:model|analysis)|confidence interval|sample size|random variables?|standard deviations?|arithmetic mean)\b/i;
const STATISTICS_KO =
	/통계|확률[ ]?분포|회귀[ ]?분석|신뢰[ ]?구간|표준[ ]?편차|표본[ ]?(?:수|크기|분포)|확률[ ]?변수|산술[ ]?평균/;
const COMPUTING_EN =
	/\b(?:computers?|computing|software|data structures?|programming|algorithms?|source code|computer programs?|computer science)\b/i;
const COMPUTING_KO =
	/컴퓨터|전산|소프트웨어|자료[ ]?구조|데이터[ ]?구조|프로그래밍|알고리즘|소스[ ]?코드/;
const STATISTICS_FIELD_EN =
	/^\s*(?:in (?:statistics|(?:a )?statistical (?:tests?|experiments?))\b|\(statistics\))/i;
const STATISTICS_FIELD_KO = /^\s*(?:통계(?:학)?에서|통계적 (?:검정|실험)에서|\(통계\))/;
const ACADEMIC_PHRASE_EN =
	/\b(?:academic writing|academic papers?|research (?:results|findings|method)|contrast|consequence|draw(?:s|ing)? (?:a |an )?conclusion|present study)\b/i;
const ACADEMIC_PHRASE_KO = /논문|연구 결과|인과[ ]?관계|앞의 내용|앞의 말|대조(?:하여|하며)?/;

type SpecializedSources = {
	businessCsv: string;
	toeicCsv: string;
	toeicGlossary: string;
	academicPhrases: string;
	statisticsGlossary: string;
	computingGlossary: string;
};

function readHeadwords(text: string, rankColumn: string) {
	return new Set(readCsv(text, ['Word', rankColumn]).map(([word]) => normalizeLearningTerm(word)));
}

function cleanGlossaryText(text: string) {
	return decodeHtmlEntities(text).replace(/<[^>]+>/g, ' ');
}

function readToeicDefinitions(xml: string) {
	const definitions = new Map<string, Set<string>[]>();
	for (const [, entry] of xml.matchAll(/<ENTRY>([\s\S]*?)<\/ENTRY>/g)) {
		const concept = /<CONCEPT>([\s\S]*?)<\/CONCEPT>/.exec(entry)?.[1];
		const definition = /<DEFINITION>([\s\S]*?)<\/DEFINITION>/.exec(entry)?.[1];
		if (!concept || !definition) continue;
		const word = normalizeLearningTerm(cleanGlossaryText(concept));
		const senses = definitions.get(word) ?? [];
		senses.push(definitionTerms(cleanGlossaryText(definition), word));
		definitions.set(word, senses);
	}
	return definitions;
}

function readGlossaryHeadwords(html: string, selector: RegExp) {
	return new Set(
		[...html.matchAll(selector)]
			.map(([, heading]) => normalizeLearningTerm(cleanGlossaryText(heading)))
			.filter(Boolean)
	);
}

export function buildSpecializedTagClassifier(sources: SpecializedSources) {
	const business = readHeadwords(sources.businessCsv, 'BSL Rank');
	const toeic = readHeadwords(sources.toeicCsv, 'TSL Rank');
	const toeicDefinitions = readToeicDefinitions(sources.toeicGlossary);
	const academicPhrases = new Set(
		sources.academicPhrases
			.split(/\r?\n/)
			.map(normalizeLearningTerm)
			.filter((phrase) => phrase.includes(' '))
	);
	const statistics = readGlossaryHeadwords(
		sources.statisticsGlossary,
		/<a\s+name\s*=\s*"[^"]+"\s*>([\s\S]*?)<\/a>/gi
	);
	const computing = readGlossaryHeadwords(
		sources.computingGlossary,
		/<dt>\s*<a href="HTML\/[^"]+\.html">([^<]+)<\/a>/gi
	);
	if (
		[business, toeic, toeicDefinitions, academicPhrases, statistics, computing].some(
			(source) => source.size === 0
		)
	) {
		throw new Error('Missing business, exam, academic phrase, or subject glossary data.');
	}

	return (voca: VocaSense, hasOtherSenses: boolean): LearningTag[] => {
		const word = normalizeLearningTerm(voca.targetText);
		const korean = decodeHtmlEntities(voca.sourceDefinition);
		const english = decodeHtmlEntities(voca.targetDefinition);
		const tags: LearningTag[] = [];
		const workplaceEn = BUSINESS_EN.test(english);
		const workplaceKo = BUSINESS_KO.test(korean);
		if ((business.has(word) && (workplaceEn || workplaceKo)) || (workplaceEn && workplaceKo)) {
			tags.push('business');
		}

		if (toeic.has(word)) {
			const gloss = definitionTerms(english, word);
			if (
				!hasOtherSenses ||
				toeicDefinitions.get(word)?.some((definition) => matchesDefinition(gloss, definition))
			) {
				tags.push('toeic');
			}
		}

		const statisticsEn = STATISTICS_EN.test(english);
		const statisticsKo = STATISTICS_KO.test(korean);
		const computingEn = COMPUTING_EN.test(english);
		const computingKo = COMPUTING_KO.test(korean);
		const specificPhrase = word.includes(' ') && !hasOtherSenses;
		if (
			(statistics.has(word) && (statisticsEn || statisticsKo || specificPhrase)) ||
			(STATISTICS_FIELD_EN.test(english) && STATISTICS_FIELD_KO.test(korean))
		) {
			tags.push('statistics');
		}
		if (
			(computing.has(word) && (computingEn || computingKo || specificPhrase)) ||
			(computingEn && computingKo)
		) {
			tags.push('computing');
		}
		if (
			specificPhrase &&
			academicPhrases.has(word) &&
			(ACADEMIC_PHRASE_EN.test(english) || ACADEMIC_PHRASE_KO.test(korean))
		) {
			tags.push('writing', 'academic');
		} else if (tags.includes('statistics')) {
			tags.push('academic');
		}
		return tags;
	};
}
