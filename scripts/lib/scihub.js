'use strict';

const cheerio = require('cheerio');

const DEFAULT_MIRRORS = [
  'https://sci-hub.se',
  'https://sci-hub.ru',
  'https://sci-hub.st',
];

function normalizeHttpUrl(rawUrl, baseUrl) {
  if (typeof rawUrl !== 'string') return null;
  let value = rawUrl.trim().replace(/\\\//g, '/');
  if (!value) return null;
  value = value.replace(/^['"]|['"]$/g, '').split('#')[0];

  try {
    const parsed = new URL(value, baseUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    return parsed.toString();
  } catch (_) {
    return null;
  }
}

function extractScihubPdfUrls(html, pageUrl) {
  const $ = cheerio.load(html);
  const urls = [];
  const add = rawUrl => {
    const url = normalizeHttpUrl(rawUrl, pageUrl);
    if (url && !urls.includes(url)) urls.push(url);
  };

  $('iframe[src], embed[src], object[data], a[href]').each((_, element) => {
    const tag = element.tagName?.toLowerCase();
    const rawUrl = tag === 'object' ? $(element).attr('data') : $(element).attr(tag === 'a' ? 'href' : 'src');
    const hint = `${rawUrl || ''} ${$(element).attr('type') || ''} ${$(element).text()}`.toLowerCase();
    if (tag === 'iframe' || tag === 'embed' || hint.includes('pdf') || hint.includes('download')) add(rawUrl);
  });

  $('[onclick]').each((_, element) => {
    const onclick = $(element).attr('onclick') || '';
    const match = onclick.match(/(?:location(?:\.href)?\s*=|window\.open\s*\()\s*['"]([^'"]+)['"]/i);
    if (match) add(match[1]);
  });

  return urls;
}

function detectBlockPage(html) {
  const text = String(html || '').toLowerCase();
  const indicators = ['captcha', 'cf-chl-', 'cloudflare ray id', 'verify you are human'];
  return indicators.find(indicator => text.includes(indicator)) || null;
}

function doiPath(doi) {
  return doi.split('/').map(encodeURIComponent).join('/');
}

async function fetchScihubPage(mirror, doi, options = {}) {
  const baseUrl = mirror.endsWith('/') ? mirror : `${mirror}/`;
  const pageUrl = new URL(doiPath(doi), baseUrl).toString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || 30000);

  try {
    const response = await (options.fetchImpl || fetch)(pageUrl, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36',
      },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const contentType = response.headers.get('content-type') || '';
    if (contentType.toLowerCase().includes('application/pdf')) {
      return { pageUrl: response.url || pageUrl, directPdfUrl: response.url || pageUrl, candidates: [], blockedBy: null };
    }

    const html = await response.text();
    return {
      pageUrl: response.url || pageUrl,
      directPdfUrl: null,
      candidates: extractScihubPdfUrls(html, response.url || pageUrl),
      blockedBy: detectBlockPage(html),
    };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  DEFAULT_MIRRORS,
  detectBlockPage,
  extractScihubPdfUrls,
  fetchScihubPage,
  normalizeHttpUrl,
};
