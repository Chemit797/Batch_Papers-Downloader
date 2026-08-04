'use strict';

const DOI_PREFIX = /^10\.\d{4,9}\//i;

function countChar(value, char) {
  return [...value].filter(item => item === char).length;
}

function trimUnmatchedSuffix(value) {
  let result = value.replace(/[.,]+$/g, '');
  const pairs = [['(', ')'], ['[', ']'], ['{', '}'], ['<', '>']];

  let changed = true;
  while (changed && result) {
    changed = false;
    for (const [open, close] of pairs) {
      if (result.endsWith(close) && countChar(result, close) > countChar(result, open)) {
        result = result.slice(0, -1).replace(/[.,]+$/g, '');
        changed = true;
      }
    }
  }
  return result;
}

function normalizeDoi(rawValue) {
  if (typeof rawValue !== 'string') return null;

  let value = rawValue.trim();
  if (!value) return null;

  value = value
    .replace(/^doi\s*:\s*/i, '')
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .trim();

  try {
    value = decodeURIComponent(value);
  } catch (_) {
    return null;
  }

  value = trimUnmatchedSuffix(value.trim());
  if (!DOI_PREFIX.test(value) || /[\u0000-\u0020\u007f]/.test(value)) return null;
  if (value.length > 512) return null;

  return value.toLowerCase();
}

function extractDois(text) {
  if (typeof text !== 'string') return [];

  const decoded = text.replace(
    /https?:\/\/(?:dx\.)?doi\.org\/[^\s"']+/gi,
    match => {
      try {
        return decodeURIComponent(match);
      } catch (_) {
        return match;
      }
    },
  );
  const matches = decoded.match(/10\.\d{4,9}\/[^\s"'\[\]{}]+/gi) || [];
  const unique = new Map();

  for (const match of matches) {
    const doi = normalizeDoi(match);
    if (doi && !unique.has(doi)) unique.set(doi, doi);
  }

  return [...unique.values()];
}

function doiToUrl(doi) {
  const normalized = normalizeDoi(doi);
  if (!normalized) throw new Error(`Invalid DOI: ${doi}`);
  return `https://doi.org/${normalized.split('/').map(encodeURIComponent).join('/')}`;
}

module.exports = {
  doiToUrl,
  extractDois,
  normalizeDoi,
};
