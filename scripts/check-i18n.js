#!/usr/bin/env node
/* Verifies that (1) every translation key used in code exists in en.ts and
 * (2) every language file has exactly the same keys as en.ts. */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

function loadDict(file) {
  let src = fs.readFileSync(path.join(root, 'src/i18n', file), 'utf8');
  src = src.replace(/^import .*$/gm, '').replace(/export default \w+;?/g, '').replace(/export type .*$/gm, '').replace(/const (\w+)(: \w+)? =/, 'module.exports =');
  const m = { exports: {} };
  new Function('module', src)(m);
  return m.exports;
}
function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out[key] = v;
    else flatten(v, key, out);
  }
  return out;
}
function walk(dir, files = []) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, files);
    else if (/\.tsx?$/.test(f)) files.push(p);
  }
  return files;
}

const en = flatten(loadDict('en.ts'));
let errors = 0;
const used = new Set();
for (const f of [...walk(path.join(root, 'app')), ...walk(path.join(root, 'src'))]) {
  if (f.includes('/i18n/')) continue;
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\bt\(\s*['"]([a-zA-Z0-9_.]+)['"]/g)) used.add(m[1]);
  for (const m of src.matchAll(/['"]((?:doc|ai|travel|onboarding|auth|money|premium|profile|dash|vault|settings)\.[a-zA-Z0-9_.]+)['"]/g)) used.add(m[1]);
}
for (const k of used) {
  if (!(k in en) && !Object.keys(en).some((e) => e.startsWith(k + '.'))) {
    console.error(`Missing in en.ts: ${k}`);
    errors++;
  }
}
for (const lang of ['tr', 'de', 'ar']) {
  const d = flatten(loadDict(`${lang}.ts`));
  for (const k of Object.keys(en)) if (!(k in d)) { console.error(`${lang}: missing ${k}`); errors++; }
  for (const k of Object.keys(d)) if (!(k in en)) { console.error(`${lang}: extra ${k}`); errors++; }
  for (const [k, v] of Object.entries(en)) {
    const vars = (v.match(/\{\w+\}/g) || []).sort().join();
    const lv = ((d[k] || '').match(/\{\w+\}/g) || []).sort().join();
    if (d[k] && vars !== lv) { console.error(`${lang}: placeholder mismatch in ${k} (${vars} vs ${lv})`); errors++; }
  }
}
console.log(`i18n: ${Object.keys(en).length} keys, ${used.size} referenced in code, ${errors} problems`);
process.exit(errors ? 1 : 0);
