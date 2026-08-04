'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DOWNLOADED_STATUSES = new Set([
  'downloaded_oa',
  'downloaded_scihub',
  'downloaded_vpn',
  'downloaded_manual',
]);

function now() {
  return new Date().toISOString();
}

function atomicWriteText(targetPath, text) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const temporaryPath = `${targetPath}.tmp-${process.pid}`;
  fs.writeFileSync(temporaryPath, text, 'utf8');
  fs.renameSync(temporaryPath, targetPath);
}

function loadProgress(outputDir) {
  const progressPath = path.join(outputDir, 'progress.json');
  if (!fs.existsSync(progressPath)) {
    return { version: 1, created_at: now(), updated_at: now(), papers: [] };
  }

  const progress = JSON.parse(fs.readFileSync(progressPath, 'utf8'));
  if (progress.version !== 1 || !Array.isArray(progress.papers)) {
    throw new Error(`Unsupported progress file: ${progressPath}`);
  }
  return progress;
}

function ensurePapers(progress, dois) {
  const known = new Map(progress.papers.map(paper => [paper.doi, paper]));
  let nextIndex = progress.papers.reduce((max, paper) => Math.max(max, paper.index || 0), 0) + 1;

  for (const doi of dois) {
    if (known.has(doi)) continue;
    const paper = {
      index: nextIndex++,
      doi,
      title: '',
      status: 'pending',
      method: '',
      source_url: '',
      filename: '',
      bytes: 0,
      sha256: '',
      note: '',
      updated_at: now(),
    };
    progress.papers.push(paper);
    known.set(doi, paper);
  }

  progress.papers.sort((a, b) => a.index - b.index);
  return progress;
}

function csvCell(value) {
  const text = String(value ?? '');
  return `"${text.replace(/"/g, '""')}"`;
}

function renderCsv(progress) {
  const headers = [
    'num', 'status', 'title', 'doi', 'method', 'source_url', 'filename', 'bytes', 'sha256', 'note',
  ];
  const rows = [headers.map(csvCell).join(',')];
  for (const paper of progress.papers) {
    rows.push([
      paper.index,
      paper.status,
      paper.title,
      paper.doi,
      paper.method,
      paper.source_url,
      paper.filename,
      paper.bytes,
      paper.sha256,
      paper.note,
    ].map(csvCell).join(','));
  }
  return `${rows.join('\n')}\n`;
}

function saveProgress(outputDir, progress) {
  progress.updated_at = now();
  for (const paper of progress.papers) paper.updated_at ||= progress.updated_at;

  atomicWriteText(path.join(outputDir, 'progress.json'), `${JSON.stringify(progress, null, 2)}\n`);
  atomicWriteText(path.join(outputDir, 'progress.csv'), renderCsv(progress));

  const unresolved = progress.papers
    .filter(paper => !DOWNLOADED_STATUSES.has(paper.status))
    .map(paper => paper.doi);
  atomicWriteText(
    path.join(outputDir, 'unresolved-dois.txt'),
    unresolved.length ? `${unresolved.join('\n')}\n` : '',
  );
}

function summarize(progress) {
  const counts = {};
  for (const paper of progress.papers) counts[paper.status] = (counts[paper.status] || 0) + 1;
  return counts;
}

module.exports = {
  DOWNLOADED_STATUSES,
  ensurePapers,
  loadProgress,
  renderCsv,
  saveProgress,
  summarize,
};
