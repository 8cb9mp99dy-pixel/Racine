// Lists class names used in js/ that no stylesheet defines. styles.css is a
// hand-kept Tailwind subset: a class used without being added there does
// nothing, silently. Run: node tools/dev/check-classes.js
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync('styles.css', 'utf8') + readFileSync('app.css', 'utf8');
const defined = new Set();
for (const m of css.matchAll(/\.((?:\\.|[A-Za-z0-9_-])+)/g)) defined.add(m[1].replace(/\\(.)/g, '$1'));

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : [];
  });
}

const missing = new Map();
for (const file of walk('js')) {
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(/class(?:Name)?(?:="|: '|=\\?")([^"'$`]+)/g)) {
    for (const name of m[1].split(/\s+/)) {
      if (!name || /[{}()<>=]/.test(name)) continue;
      if (!defined.has(name)) missing.set(name, [...(missing.get(name) ?? []), file]);
    }
  }
  for (const m of src.matchAll(/'([a-z][a-z0-9:/[\].%_-]*(?: [a-z][a-z0-9:/[\].%_-]*)+)'/g)) {
    for (const name of m[1].split(' ')) if (/[-:]/.test(name) && !defined.has(name)) missing.set(name, [...(missing.get(name) ?? []), file]);
  }
}
for (const [name, files] of [...missing].sort()) console.log(name.padEnd(36), [...new Set(files)].join(', '));
console.log(missing.size ? `\n${missing.size} class(es) not defined` : 'All classes defined');
