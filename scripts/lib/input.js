'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { extractDois, normalizeDoi } = require('./doi');

function loadInputDois(inputPaths, inlineDois) {
  const ordered = new Map();

  for (const inputPath of inputPaths) {
    const resolved = path.resolve(inputPath);
    if (!fs.existsSync(resolved)) throw new Error(`Input file not found: ${resolved}`);
    const text = fs.readFileSync(resolved, 'utf8');
    for (const doi of extractDois(text)) ordered.set(doi, doi);
  }

  for (const rawDoi of inlineDois) {
    const doi = normalizeDoi(rawDoi);
    if (!doi) throw new Error(`Invalid DOI: ${rawDoi}`);
    ordered.set(doi, doi);
  }

  return [...ordered.values()];
}

module.exports = { loadInputDois };
