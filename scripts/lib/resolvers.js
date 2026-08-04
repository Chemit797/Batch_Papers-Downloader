'use strict';

const { doiToUrl } = require('./doi');

function encodeDoiPath(doi) {
  return doi.split('/').map(encodeURIComponent).join('/');
}

function addCandidate(target, url, source) {
  if (typeof url !== 'string' || !url.trim()) return;
  try {
    const parsed = new URL(url.trim());
    if (!['http:', 'https:'].includes(parsed.protocol)) return;
    parsed.hash = '';
    const normalized = parsed.toString();
    if (!target.some(item => item.url === normalized)) target.push({ url: normalized, source });
  } catch (_) {
    // Ignore malformed provider URLs.
  }
}

async function fetchJson(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || 20000);
  try {
    const response = await (options.fetchImpl || fetch)(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Batch-Papers-Downloader/2.0',
      },
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function resolveOpenAlex(doi, options = {}) {
  const params = options.email ? `?mailto=${encodeURIComponent(options.email)}` : '';
  const url = `https://api.openalex.org/works/doi:${encodeDoiPath(doi)}${params}`;
  const data = await fetchJson(url, options);
  if (!data) return { provider: 'openalex', title: null, candidates: [] };

  const candidates = [];
  addCandidate(candidates, data.best_oa_location?.pdf_url, 'openalex-best');
  addCandidate(candidates, data.primary_location?.pdf_url, 'openalex-primary');
  for (const location of data.locations || []) {
    addCandidate(candidates, location?.pdf_url, 'openalex-location');
  }

  return { provider: 'openalex', title: data.title || null, candidates };
}

async function resolveCrossref(doi, options = {}) {
  const url = `https://api.crossref.org/works/${encodeURIComponent(doi)}`;
  const data = await fetchJson(url, options);
  const message = data?.message;
  if (!message) return { provider: 'crossref', title: null, candidates: [] };

  const candidates = [];
  for (const link of message.link || []) {
    if ((link['content-type'] || '').toLowerCase().includes('pdf')) {
      addCandidate(candidates, link.URL, 'crossref-link');
    }
  }

  return {
    provider: 'crossref',
    title: Array.isArray(message.title) ? message.title[0] || null : null,
    candidates,
  };
}

async function resolveUnpaywall(doi, options = {}) {
  if (!options.email) return { provider: 'unpaywall', title: null, candidates: [] };
  const url = `https://api.unpaywall.org/v2/${encodeURIComponent(doi)}?email=${encodeURIComponent(options.email)}`;
  const data = await fetchJson(url, options);
  if (!data) return { provider: 'unpaywall', title: null, candidates: [] };

  const candidates = [];
  addCandidate(candidates, data.best_oa_location?.url_for_pdf, 'unpaywall-best');
  for (const location of data.oa_locations || []) {
    addCandidate(candidates, location?.url_for_pdf, 'unpaywall-location');
  }

  return { provider: 'unpaywall', title: data.title || null, candidates };
}

async function resolvePublicCandidates(doi, options = {}) {
  const resolvers = [resolveOpenAlex(doi, options), resolveCrossref(doi, options)];
  if (options.email) resolvers.push(resolveUnpaywall(doi, options));

  const settled = await Promise.allSettled(resolvers);
  const candidates = [];
  const errors = [];
  let title = null;

  for (const result of settled) {
    if (result.status === 'rejected') {
      errors.push(result.reason?.message || String(result.reason));
      continue;
    }
    title ||= result.value.title;
    for (const candidate of result.value.candidates) {
      addCandidate(candidates, candidate.url, candidate.source);
    }
  }

  return { title, candidates, errors, doiUrl: doiToUrl(doi) };
}

module.exports = {
  addCandidate,
  fetchJson,
  resolveCrossref,
  resolveOpenAlex,
  resolvePublicCandidates,
  resolveUnpaywall,
};
