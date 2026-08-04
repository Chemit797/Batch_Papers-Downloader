'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { resolvePublicCandidates } = require('../scripts/lib/resolvers');

test('merges and deduplicates OpenAlex and Crossref PDF candidates', async () => {
  const sharedPdf = 'https://repository.example/paper.pdf';
  const fetchImpl = async url => {
    if (url.includes('api.openalex.org')) {
      return new Response(JSON.stringify({
        title: 'Resolved title',
        best_oa_location: { pdf_url: sharedPdf },
        primary_location: { pdf_url: sharedPdf },
        locations: [{ pdf_url: 'https://repository.example/alternate.pdf' }],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.includes('api.crossref.org')) {
      return new Response(JSON.stringify({
        message: {
          title: ['Crossref title'],
          link: [{ URL: sharedPdf, 'content-type': 'application/pdf' }],
        },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const result = await resolvePublicCandidates('10.1000/test', { fetchImpl });
  assert.equal(result.title, 'Resolved title');
  assert.deepEqual(result.candidates.map(candidate => candidate.url), [
    sharedPdf,
    'https://repository.example/alternate.pdf',
  ]);
});
