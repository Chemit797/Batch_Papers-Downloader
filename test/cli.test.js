'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseArgs, shouldRunOa, shouldRunScihub } = require('../scripts/download_papers');

test('uses Sci-Hub by default and supports an explicit opt-out', () => {
  assert.equal(parseArgs(['--stage', 'scihub']).allowScihub, true);
  assert.equal(parseArgs(['--stage', 'all', '--no-scihub']).allowScihub, false);
  assert.throws(
    () => parseArgs(['--stage', 'scihub', '--no-scihub']),
    /Sci-Hub is disabled/,
  );
});

test('selects records by deterministic stage status', () => {
  assert.equal(shouldRunOa({ status: 'pending' }, false), true);
  assert.equal(shouldRunOa({ status: 'oa_unavailable' }, false), false);
  assert.equal(shouldRunScihub({ status: 'oa_unavailable' }, false), true);
  assert.equal(shouldRunScihub({ status: 'awaiting_institution' }, false), true);
  assert.equal(shouldRunScihub({ status: 'downloaded_oa' }, true), false);
});
