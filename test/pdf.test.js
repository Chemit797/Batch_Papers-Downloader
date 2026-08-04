'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { fetchPdf, sanitizeFilename, validatePdfBuffer } = require('../scripts/lib/pdf');

function fakePdf(size = 6000) {
  return Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(size - 9, 0x20)]);
}

test('accepts a sufficiently large PDF buffer and hashes it', () => {
  const result = validatePdfBuffer(fakePdf());
  assert.equal(result.valid, true);
  assert.equal(result.bytes, 6000);
  assert.match(result.sha256, /^[a-f0-9]{64}$/);
});

test('rejects HTML and undersized files', () => {
  assert.equal(validatePdfBuffer(Buffer.from('<html>blocked</html>')).valid, false);
  assert.equal(validatePdfBuffer(Buffer.from('%PDF-1.7')).valid, false);
});

test('sanitizes Windows filename characters and reserved names', () => {
  assert.equal(sanitizeFilename('A <paper>: test?'), 'A paper test');
  assert.equal(sanitizeFilename('CON'), '_CON');
});

test('fetchPdf accepts a real PDF response and rejects HTML', async () => {
  const pdf = fakePdf();
  const ok = await fetchPdf('https://example.test/paper.pdf', {
    fetchImpl: async () => new Response(pdf, {
      status: 200,
      headers: { 'content-type': 'application/pdf' },
    }),
  });
  assert.equal(ok.bytes, 6000);

  await assert.rejects(
    fetchPdf('https://example.test/error.pdf', {
      fetchImpl: async () => new Response('<html>blocked</html>', { status: 200 }),
    }),
    /file too small|missing %PDF-/,
  );
});
