#!/usr/bin/env node
/* Developer helper for translations.
 *   node scripts/i18n-tools.js missing <lang> <out.json>   -> flat {key: englishText} of keys missing in <lang>
 *   node scripts/i18n-tools.js merge <lang> <translated.json> -> merges flat translations into src/i18n/<lang>.ts
 * Placeholders such as {n} must be kept exactly; merge refuses strings whose placeholders differ from English. */
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'src/i18n');
const load = (f) => {
  let s = fs.readFileSync(path.join(dir, f), 'utf8').replace(/^import .*$/gm, '').replace(/export default \w+;?/g, '').replace(/export type .*$/gm, '').replace(/const (\w+)(: \w+)? =/, 'module.exports =');
  const m = { exports: {} };
  new Function('module', s)(m);
  return m.exports;
};
const flat = (o, p = '', r = {}) => { for (const [k, v] of Object.entries(o)) { const kk = p ? `${p}.${k}` : k; typeof v === 'string' ? (r[kk] = v) : flat(v, kk, r); } return r; };
const ph = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();
const [, , cmd, lang, file] = process.argv;
const en = flat(load('en.ts'));
if (cmd === 'missing') {
  const d = flat(load(`${lang}.ts`));
  const out = {};
  for (const k of Object.keys(en)) if (!(k in d)) out[k] = en[k];
  fs.writeFileSync(file, JSON.stringify(out, null, 1));
  console.log(`${Object.keys(out).length} missing keys for ${lang}`);
} else if (cmd === 'merge') {
  const tree = load(`${lang}.ts`);
  const add = JSON.parse(fs.readFileSync(file, 'utf8'));
  let n = 0, bad = 0;
  for (const [k, v] of Object.entries(add)) {
    if (!(k in en)) { console.error('unknown key', k); bad++; continue; }
    if (typeof v !== 'string' || !v.trim()) { console.error('empty', k); bad++; continue; }
    if (ph(v) !== ph(en[k])) { console.error('placeholder mismatch', k, ph(en[k]), 'vs', ph(v)); bad++; continue; }
    const parts = k.split('.');
    let cur = tree;
    parts.slice(0, -1).forEach((p) => (cur = cur[p] = cur[p] || {}));
    cur[parts[parts.length - 1]] = v;
    n++;
  }
  // Re-emit in the same key order as en.ts so the files stay diffable.
  const order = (e, t) => Object.fromEntries(Object.keys(e).filter((k) => k in t).map((k) => [k, typeof e[k] === 'string' ? t[k] : order(e[k], t[k])]));
  const out = order(load('en.ts'), tree);
  fs.writeFileSync(path.join(dir, `${lang}.ts`), `import type { Dictionary } from './en';\n\nconst ${lang}: Dictionary = ${JSON.stringify(out, null, 2)};\n\nexport default ${lang};\n`);
  console.log(`merged ${n} keys into ${lang}.ts (${bad} rejected)`);
  process.exit(bad ? 1 : 0);
}
