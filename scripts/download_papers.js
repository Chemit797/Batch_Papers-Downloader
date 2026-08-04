#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { normalizeDoi } = require('./lib/doi');
const { loadInputDois } = require('./lib/input');
const {
  atomicWriteFile,
  buildPdfFilename,
  fetchPdf,
  importPdf,
} = require('./lib/pdf');
const {
  DOWNLOADED_STATUSES,
  ensurePapers,
  loadProgress,
  saveProgress,
  summarize,
} = require('./lib/progress');
const { resolvePublicCandidates } = require('./lib/resolvers');
const { DEFAULT_MIRRORS, fetchScihubPage } = require('./lib/scihub');

const HELP = `Batch Papers Downloader

Usage:
  node scripts/download_papers.js --input <file> [options]
  node scripts/download_papers.js --doi <doi> [options]
  node scripts/download_papers.js --output <dir> --stage scihub
  node scripts/download_papers.js --output <dir> --doi <doi> --import-file <pdf> --method vpn

Inputs:
  --input <file>             RIS, BibTeX, CSV, or plain-text DOI input (repeatable)
  --doi <doi>                Inline DOI (repeatable)
  --output <dir>             PDF and progress directory (default: ./papers)

Stages:
  --stage oa                 Query public sources only (default)
  --stage scihub             Process public-source failures through Sci-Hub
  --stage all                Run public sources, then Sci-Hub
  --no-scihub                Skip the Sci-Hub fallback for this run
  --scihub-mirror <url>      Override/add a Sci-Hub mirror (repeatable)

Public-source options:
  --email <email>            Enable Unpaywall and OpenAlex polite-pool requests
  --retry                    Retry records already attempted by this stage

Verification options:
  --timeout-ms <number>      Per-request timeout (default: 30000)
  --min-pdf-bytes <number>   Minimum accepted PDF size (default: 5000)
  --scihub-delay-ms <number> Delay between Sci-Hub papers (default: 5000)

Import an institutional/manual result:
  --import-file <pdf>        Validate and copy an externally downloaded PDF
  --method <vpn|manual>      Source method for an imported PDF
  --doi <doi>                DOI associated with the imported PDF
`;

function readOptionValue(argv, index, inlineValue) {
  if (inlineValue !== undefined) return { value: inlineValue, nextIndex: index };
  if (index + 1 >= argv.length || argv[index + 1].startsWith('--')) {
    throw new Error(`Missing value for ${argv[index]}`);
  }
  return { value: argv[index + 1], nextIndex: index + 1 };
}

function parseArgs(argv) {
  const options = {
    allowScihub: true,
    dois: [],
    email: '',
    help: false,
    importFile: '',
    inputs: [],
    method: '',
    minPdfBytes: 5000,
    outputDir: path.resolve('papers'),
    retry: false,
    scihubDelayMs: 5000,
    scihubMirrors: [],
    stage: 'oa',
    timeoutMs: 30000,
  };

  const valueOptions = new Map([
    ['--doi', 'dois'],
    ['--email', 'email'],
    ['--import-file', 'importFile'],
    ['--input', 'inputs'],
    ['--method', 'method'],
    ['--min-pdf-bytes', 'minPdfBytes'],
    ['--output', 'outputDir'],
    ['--scihub-delay-ms', 'scihubDelayMs'],
    ['--scihub-mirror', 'scihubMirrors'],
    ['--stage', 'stage'],
    ['--timeout-ms', 'timeoutMs'],
  ]);

  for (let i = 0; i < argv.length; i++) {
    const argument = argv[i];
    if (argument === '--help' || argument === '-h') {
      options.help = true;
      continue;
    }
    if (argument === '--allow-scihub') {
      options.allowScihub = true;
      continue;
    }
    if (argument === '--no-scihub') {
      options.allowScihub = false;
      continue;
    }
    if (argument === '--retry') {
      options.retry = true;
      continue;
    }
    if (!argument.startsWith('--')) {
      options.inputs.push(argument);
      continue;
    }

    const [name, inlineValue] = argument.split(/=(.*)/s, 2);
    const target = valueOptions.get(name);
    if (!target) throw new Error(`Unknown option: ${name}`);
    const parsed = readOptionValue(argv, i, inlineValue);
    i = parsed.nextIndex;
    if (Array.isArray(options[target])) options[target].push(parsed.value);
    else options[target] = parsed.value;
  }

  options.outputDir = path.resolve(options.outputDir);
  for (const key of ['minPdfBytes', 'scihubDelayMs', 'timeoutMs']) {
    options[key] = Number(options[key]);
    if (!Number.isFinite(options[key]) || options[key] < 0) throw new Error(`Invalid ${key}`);
  }
  if (!['oa', 'scihub', 'all'].includes(options.stage)) throw new Error(`Invalid stage: ${options.stage}`);
  if (options.stage === 'scihub' && !options.allowScihub) {
    throw new Error('Sci-Hub is disabled for this run; remove --no-scihub or use --stage oa');
  }

  return options;
}

function errorMessage(error) {
  if (error?.name === 'AbortError') return 'request timed out';
  return error?.message || String(error);
}

function updateDownloadedRecord(record, result, method, sourceUrl, filename) {
  record.status = `downloaded_${method}`;
  record.method = method;
  record.source_url = sourceUrl;
  record.filename = filename;
  record.bytes = result.bytes;
  record.sha256 = result.sha256;
  record.note = '';
  record.updated_at = new Date().toISOString();
}

async function tryPdfCandidates(record, candidates, options, method) {
  const errors = [];
  const filename = buildPdfFilename(record);
  const targetPath = path.join(options.outputDir, filename);

  for (const candidate of candidates) {
    try {
      console.log(`  Trying ${candidate.source}: ${candidate.url}`);
      const result = await fetchPdf(candidate.url, {
        headers: candidate.referer ? { Referer: candidate.referer } : {},
        minBytes: options.minPdfBytes,
        timeoutMs: options.timeoutMs,
      });
      atomicWriteFile(targetPath, result.buffer);
      updateDownloadedRecord(record, result, method, result.finalUrl, filename);
      return { downloaded: true, errors };
    } catch (error) {
      errors.push(`${candidate.source}: ${errorMessage(error)}`);
    }
  }

  return { downloaded: false, errors };
}

function shouldRunOa(record, retry) {
  if (DOWNLOADED_STATUSES.has(record.status)) return false;
  if (retry) return true;
  return record.status === 'pending';
}

async function runOaStage(progress, options) {
  const papers = progress.papers.filter(record => shouldRunOa(record, options.retry));
  console.log(`Public-source stage: ${papers.length} paper(s)`);

  for (let i = 0; i < papers.length; i++) {
    const record = papers[i];
    console.log(`[OA ${i + 1}/${papers.length}] ${record.doi}`);

    try {
      const resolved = await resolvePublicCandidates(record.doi, options);
      if (resolved.title) record.title = resolved.title;
      const result = await tryPdfCandidates(record, resolved.candidates, options, 'oa');

      if (!result.downloaded) {
        record.status = 'oa_unavailable';
        record.method = '';
        record.source_url = '';
        record.note = [...resolved.errors, ...result.errors].join(' | ') || 'No downloadable public PDF candidate';
        record.updated_at = new Date().toISOString();
      }
    } catch (error) {
      record.status = 'oa_unavailable';
      record.note = errorMessage(error);
      record.updated_at = new Date().toISOString();
    }

    console.log(`  -> ${record.status}`);
    saveProgress(options.outputDir, progress);
  }
}

function shouldRunScihub(record, retry) {
  if (DOWNLOADED_STATUSES.has(record.status)) return false;
  if (retry) return record.status !== 'pending';
  return ['oa_unavailable', 'awaiting_institution'].includes(record.status);
}

async function runScihubStage(progress, options) {
  const mirrors = options.scihubMirrors.length ? options.scihubMirrors : DEFAULT_MIRRORS;
  const papers = progress.papers.filter(record => shouldRunScihub(record, options.retry));
  console.log(`Sci-Hub stage: ${papers.length} paper(s), ${mirrors.length} mirror(s)`);

  for (let i = 0; i < papers.length; i++) {
    const record = papers[i];
    const errors = [];
    let downloaded = false;
    console.log(`[Sci-Hub ${i + 1}/${papers.length}] ${record.doi}`);

    for (const mirror of mirrors) {
      try {
        const page = await fetchScihubPage(mirror, record.doi, options);
        if (page.blockedBy) {
          errors.push(`${mirror}: blocked by ${page.blockedBy}`);
          continue;
        }
        const urls = page.directPdfUrl ? [page.directPdfUrl] : page.candidates;
        const candidates = urls.map(url => ({
          url,
          source: `scihub:${new URL(mirror).hostname}`,
          referer: page.pageUrl,
        }));
        const result = await tryPdfCandidates(record, candidates, options, 'scihub');
        errors.push(...result.errors);
        if (result.downloaded) {
          downloaded = true;
          break;
        }
        if (!candidates.length) errors.push(`${mirror}: no PDF link found`);
      } catch (error) {
        errors.push(`${mirror}: ${errorMessage(error)}`);
      }
    }

    if (!downloaded) {
      record.status = 'awaiting_institution';
      record.method = '';
      record.source_url = '';
      record.note = errors.join(' | ') || 'Sci-Hub did not return a valid PDF';
      record.updated_at = new Date().toISOString();
    }

    console.log(`  -> ${record.status}`);
    saveProgress(options.outputDir, progress);
    if (i < papers.length - 1 && options.scihubDelayMs > 0) {
      await new Promise(resolve => setTimeout(resolve, options.scihubDelayMs));
    }
  }
}

function importExternalPdf(progress, options) {
  if (options.dois.length !== 1) throw new Error('Import requires exactly one --doi');
  if (!['vpn', 'manual'].includes(options.method)) throw new Error('Import requires --method vpn or manual');
  if (!options.importFile) throw new Error('Import requires --import-file');

  const doi = normalizeDoi(options.dois[0]);
  if (!doi) throw new Error(`Invalid DOI: ${options.dois[0]}`);
  ensurePapers(progress, [doi]);
  const record = progress.papers.find(paper => paper.doi === doi);
  const filename = buildPdfFilename(record);
  const targetPath = path.join(options.outputDir, filename);
  const validation = importPdf(path.resolve(options.importFile), targetPath, options.minPdfBytes);
  updateDownloadedRecord(record, validation, options.method, path.resolve(options.importFile), filename);
  saveProgress(options.outputDir, progress);
  console.log(`Imported ${filename} as ${record.status}`);
}

function printSummary(progress, outputDir) {
  const counts = summarize(progress);
  console.log('\nSummary');
  for (const [status, count] of Object.entries(counts).sort()) console.log(`  ${status}: ${count}`);
  console.log(`  progress: ${path.join(outputDir, 'progress.csv')}`);
  console.log(`  unresolved: ${path.join(outputDir, 'unresolved-dois.txt')}`);
}

async function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  if (options.help) {
    console.log(HELP);
    return;
  }

  fs.mkdirSync(options.outputDir, { recursive: true });
  const progress = loadProgress(options.outputDir);

  if (options.importFile) {
    importExternalPdf(progress, options);
    printSummary(progress, options.outputDir);
    return;
  }

  const inputDois = loadInputDois(options.inputs, options.dois);
  if (inputDois.length) ensurePapers(progress, inputDois);
  if (!progress.papers.length) throw new Error('No DOI found. Pass --input or --doi.');
  saveProgress(options.outputDir, progress);

  if (options.stage === 'oa' || options.stage === 'all') await runOaStage(progress, options);
  if ((options.stage === 'scihub' || options.stage === 'all') && options.allowScihub) {
    await runScihubStage(progress, options);
  }
  printSummary(progress, options.outputDir);
}

if (require.main === module) {
  main().catch(error => {
    console.error(`ERROR: ${errorMessage(error)}`);
    process.exitCode = 1;
  });
}

module.exports = {
  HELP,
  importExternalPdf,
  main,
  parseArgs,
  runOaStage,
  runScihubStage,
  shouldRunOa,
  shouldRunScihub,
  tryPdfCandidates,
};
