import { describe, expect, it } from 'vitest';

import { decodeXmlText, lookupSynonyms, parseWordnetXml } from '../../scripts/wordnet-synonyms';

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<LexicalResource>
  <Lexicon id="oewn">
    <LexicalEntry id="oewn-decide-v">
      <Lemma writtenForm="decide" partOfSpeech="v"/>
      <Sense id="s1" synset="syn-decide-v"/>
      <Sense id="s2" synset="syn-settle-v"/>
    </LexicalEntry>
    <LexicalEntry id="oewn-determine-v">
      <Lemma writtenForm="determine" partOfSpeech="v"/>
      <Sense id="s3" synset="syn-decide-v"/>
    </LexicalEntry>
    <LexicalEntry id="oewn-settle-v">
      <Lemma writtenForm="settle" partOfSpeech="v"/>
      <Sense id="s4" synset="syn-settle-v"/>
    </LexicalEntry>
    <LexicalEntry id="oewn-make_up_one-ap-s_mind-v">
      <Lemma writtenForm="make up one&apos;s mind" partOfSpeech="v"/>
      <Form writtenForm="made up one&apos;s mind"/>
      <Sense id="s5" synset="syn-decide-v"/>
    </LexicalEntry>
    <LexicalEntry id="oewn-decide-n">
      <Lemma writtenForm="Decide" partOfSpeech="n"/>
      <Sense id="s6" synset="syn-decide-n"/>
    </LexicalEntry>
    <LexicalEntry id="oewn-choice-n">
      <Lemma writtenForm="choice" partOfSpeech="n"/>
      <Sense id="s7" synset="syn-decide-n"/>
    </LexicalEntry>
    <LexicalEntry id="oewn-big-a">
      <Lemma writtenForm="big" partOfSpeech="a"/>
      <Sense id="s8" synset="syn-big-a"/>
    </LexicalEntry>
    <LexicalEntry id="oewn-large-s">
      <Lemma writtenForm="large" partOfSpeech="s"/>
      <Sense id="s9" synset="syn-big-a"/>
    </LexicalEntry>
  </Lexicon>
</LexicalResource>`;

describe('wordnet synonyms', () => {
	const index = parseWordnetXml(XML);

	it('collects same-POS synonyms across all senses with irregular forms', () => {
		expect(lookupSynonyms(index, 'decide', 'verb')).toEqual({
			found: true,
			senseCount: 2,
			lemmas: ['determine', "make up one's mind", 'settle'],
			texts: ['determine', "made up one's mind", "make up one's mind", 'settle']
		});
	});

	it('does not mix parts of speech', () => {
		expect(lookupSynonyms(index, 'decide', 'noun').lemmas).toEqual(['choice']);
	});

	it('treats satellite adjectives as adjectives', () => {
		expect(lookupSynonyms(index, 'big', 'adjective').lemmas).toEqual(['large']);
		expect(lookupSynonyms(index, 'large', 'adjective').lemmas).toEqual(['big']);
	});

	it('normalizes case and spacing of the target', () => {
		expect(lookupSynonyms(index, "  Make  up one's MIND ", 'verb').lemmas).toEqual([
			'decide',
			'determine'
		]);
	});

	it('reports missing targets and unsupported parts of speech', () => {
		expect(lookupSynonyms(index, 'unknown', 'verb').found).toBe(false);
		expect(lookupSynonyms(index, 'decide', 'pronoun')).toEqual({
			found: false,
			senseCount: 0,
			lemmas: [],
			texts: []
		});
	});

	it('decodes XML entities', () => {
		expect(decodeXmlText('a &amp; b &apos;c&apos; &#233; &#x41;')).toBe("a & b 'c' é A");
	});
});
