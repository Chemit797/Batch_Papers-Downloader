'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { doiToUrl, extractDois, normalizeDoi } = require('../scripts/lib/doi');

test('normalizes DOI URLs and trailing prose punctuation', () => {
  assert.equal(
    normalizeDoi(' https://doi.org/10.1038/S41586-020-2649-2. '),
    '10.1038/s41586-020-2649-2',
  );
});

test('preserves balanced punctuation in legacy DOI suffixes', () => {
  const legacy = '10.1002/(SICI)1097-0290(199601)45:1<1::AID-BIT1>3.0.CO;2-2';
  assert.equal(normalizeDoi(legacy), legacy.toLowerCase());
});

test('extracts unique DOIs from mixed RIS, BibTeX, and prose', () => {
  const input = `
DO  - 10.1038/s41586-020-2649-2
doi = {10.7717/peerj.4375},
Duplicate: https://doi.org/10.1038/s41586-020-2649-2.
`;
  assert.deepEqual(extractDois(input), [
    '10.1038/s41586-020-2649-2',
    '10.7717/peerj.4375',
  ]);
});

test('rejects malformed values and builds resolver URLs', () => {
  assert.equal(normalizeDoi('not-a-doi'), null);
  assert.equal(doiToUrl('10.7717/peerj.4375'), 'https://doi.org/10.7717/peerj.4375');
});
