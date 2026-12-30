#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const patterns = [
  ['translation', /을 통해|를 통해|라는 점|에 있어|에 대한|로 하여금|하게 만든다|하게 만들었다|로 이어진다|을 보여준다|를 보여준다|을 드러낸다|를 드러낸다|을 시사한다|를 시사한다/g],
  ['critic-speak', /태도|본질|사명|서사|전선|통찰|구원|시선|의미망|구조가 반복|무게를/g],
  ['inflation', /거대한|위대한|극심한|엄숙한|압도적인|처절한|영혼|운명|문명의 불씨|인류의 불씨/g],
  ['weak-verbs', /붙들었|받아들였|읽어냈|간파|설파|일깨웠|새겼|마주했|향하고 있/g],
];

const textKeys = new Set([
  'serviceGreeting',
  'serviceIntro',
  'celebIntro',
  'bridge',
  'outro',
  'featuredQuote',
  'philosophy',
  'summary',
  'contextMain',
  'after',
  'text',
]);

function walk(input) {
  const stat = fs.statSync(input);
  if (stat.isDirectory()) {
    return fs.readdirSync(input).flatMap((name) => walk(path.join(input, name)));
  }
  return [input];
}

function flattenJson(value, prefix = '') {
  const out = [];
  if (typeof value === 'string') {
    const key = prefix.split('.').pop();
    if (!prefix || textKeys.has(key) || /^summaryParts\.\d+$/.test(prefix) || /^context(Main)?Parts\.\d+$/.test(prefix)) {
      out.push([prefix || '<root>', value]);
    }
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => out.push(...flattenJson(item, `${prefix}.${index}`.replace(/^\./, ''))));
  } else if (value && typeof value === 'object') {
    Object.entries(value).forEach(([key, item]) => out.push(...flattenJson(item, `${prefix}.${key}`.replace(/^\./, ''))));
  }
  return out;
}

function scanText(file, label, text) {
  const lines = text.split(/\r?\n/);
  const hits = [];
  for (let i = 0; i < lines.length; i++) {
    for (const [kind, regex] of patterns) {
      regex.lastIndex = 0;
      const matches = [...lines[i].matchAll(regex)].map((m) => m[0]);
      if (matches.length) {
        hits.push({ file, label, line: i + 1, kind, matches: [...new Set(matches)], text: lines[i].trim() });
      }
    }
  }
  return hits;
}

const inputs = process.argv.slice(2);
if (!inputs.length) {
  console.error('Usage: node audit_ko_script.cjs <file-or-directory> [...]');
  process.exit(2);
}

const allHits = [];
for (const input of inputs) {
  for (const file of walk(input)) {
    if (!/\.(json|md|txt)$/.test(file)) continue;
    const raw = fs.readFileSync(file, 'utf8');
    if (/\.json$/.test(file)) {
      try {
        const json = JSON.parse(raw);
        for (const [label, text] of flattenJson(json)) {
          allHits.push(...scanText(file, label, text));
        }
        continue;
      } catch {
        // Fall through to plain text scanning.
      }
    }
    allHits.push(...scanText(file, '<text>', raw));
  }
}

for (const hit of allHits) {
  console.log(`${hit.file}:${hit.label}:${hit.line} [${hit.kind}] ${hit.matches.join(', ')} :: ${hit.text}`);
}
console.error(`hits=${allHits.length}`);
