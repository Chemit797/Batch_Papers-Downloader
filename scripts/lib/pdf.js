'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_MAX_BYTES = 150 * 1024 * 1024;

function validatePdfBuffer(buffer, minBytes = 5000) {
  if (!Buffer.isBuffer(buffer)) return { valid: false, reason: 'response is not a buffer' };
  if (buffer.length < minBytes) {
    return { valid: false, reason: `file too small (${buffer.length} bytes)` };
  }
  if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    return { valid: false, reason: 'missing %PDF- header' };
  }

  return {
    valid: true,
    bytes: buffer.length,
    sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
  };
}

function sanitizeFilename(value, fallback = 'paper') {
  let result = String(value || fallback)
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '');

  if (!result) result = fallback;
  const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
  if (reserved.test(result)) result = `_${result}`;
  if (result.length > 180) result = result.slice(0, 180).trim().replace(/[. ]+$/g, '');
  return result || fallback;
}

function buildPdfFilename(record) {
  const index = String(record.index || 0).padStart(3, '0');
  const label = sanitizeFilename(record.title || record.doi, 'paper');
  return `${index}_${label}.pdf`;
}

function atomicWriteFile(targetPath, buffer) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const temporaryPath = `${targetPath}.part-${process.pid}`;
  fs.writeFileSync(temporaryPath, buffer);
  fs.renameSync(temporaryPath, targetPath);
}

async function fetchPdf(url, options = {}) {
  const {
    fetchImpl = fetch,
    headers = {},
    maxBytes = DEFAULT_MAX_BYTES,
    minBytes = 5000,
    timeoutMs = 30000,
  } = options;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        Accept: 'application/pdf,application/octet-stream;q=0.9,*/*;q=0.1',
        'User-Agent': 'Batch-Papers-Downloader/2.0',
        ...headers,
      },
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const declaredLength = Number(response.headers.get('content-length') || 0);
    if (declaredLength > maxBytes) throw new Error(`file exceeds ${maxBytes} bytes`);

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > maxBytes) throw new Error(`file exceeds ${maxBytes} bytes`);
    const validation = validatePdfBuffer(buffer, minBytes);
    if (!validation.valid) throw new Error(validation.reason);

    return {
      ...validation,
      buffer,
      finalUrl: response.url || url,
      contentType: response.headers.get('content-type') || '',
    };
  } finally {
    clearTimeout(timer);
  }
}

function importPdf(sourcePath, targetPath, minBytes = 5000) {
  const buffer = fs.readFileSync(sourcePath);
  const validation = validatePdfBuffer(buffer, minBytes);
  if (!validation.valid) throw new Error(`Invalid PDF: ${validation.reason}`);
  atomicWriteFile(targetPath, buffer);
  return validation;
}

module.exports = {
  atomicWriteFile,
  buildPdfFilename,
  fetchPdf,
  importPdf,
  sanitizeFilename,
  validatePdfBuffer,
};
