'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  detectBlockPage,
  extractScihubPdfUrls,
  normalizeHttpUrl,
} = require('../scripts/lib/scihub');

test('extracts iframe and onclick PDF candidates', () => {
  const html = `
    <iframe id="pdf" src="//cdn.example/paper.pdf#view=FitH"></iframe>
    <button onclick="location.href='/download/second.pdf?download=true'">save</button>
  `;
  assert.deepEqual(extractScihubPdfUrls(html, 'https://mirror.example/10.1/test'), [
    'https://cdn.example/paper.pdf',
    'https://mirror.example/download/second.pdf?download=true',
  ]);
});

test('normalizes only HTTP URLs', () => {
  assert.equal(normalizeHttpUrl('//cdn.example/a.pdf', 'https://mirror.example'), 'https://cdn.example/a.pdf');
  assert.equal(normalizeHttpUrl('javascript:alert(1)', 'https://mirror.example'), null);
});

test('detects common anti-bot pages', () => {
  assert.equal(detectBlockPage('<div>Verify you are human</div>'), 'verify you are human');
  assert.equal(detectBlockPage('<html>paper page</html>'), null);
});
