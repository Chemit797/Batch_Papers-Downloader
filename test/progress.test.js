'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ensurePapers,
  loadProgress,
  renderCsv,
  saveProgress,
} = require('../scripts/lib/progress');

test('persists stable paper indexes and escapes CSV values', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'papers-progress-'));
  try {
    const progress = loadProgress(directory);
    ensurePapers(progress, ['10.1000/one', '10.1000/two']);
    progress.papers[0].title = 'A "quoted" title';
    saveProgress(directory, progress);

    const loaded = loadProgress(directory);
    ensurePapers(loaded, ['10.1000/two', '10.1000/three']);
    assert.deepEqual(loaded.papers.map(paper => paper.index), [1, 2, 3]);
    assert.match(renderCsv(loaded), /"A ""quoted"" title"/);
    assert.equal(fs.existsSync(path.join(directory, 'unresolved-dois.txt')), true);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
