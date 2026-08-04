'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseArgs, shouldRunOa, shouldRunScihub } = require('../scripts/download_papers');

test('requires explicit Sci-Hub consent', () => {
  assert.throws(
    () => parseArgs(['--stage', 'scihub']),
    /explicit --allow-scihub consent/,
  );
  assert.equal(parseArgs(['--stage', 'scihub', '--allow-scihub']).allowScihub, true);
});

test('selects records by deterministic stage status', () => {
  assert.equal(shouldRunOa({ status: 'pending' }, false), true);
  assert.equal(shouldRunOa({ status: 'oa_unavailable' }, false), false);
  assert.equal(shouldRunScihub({ status: 'oa_unavailable' }, false), true);
  assert.equal(shouldRunScihub({ status: 'awaiting_institution' }, false), true);
  assert.equal(shouldRunScihub({ status: 'downloaded_oa' }, true), false);
});
