#!/usr/bin/env node
// node --check on every script the app ships, plus tools and tests.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const walk = (dir) =>
  fs.existsSync(path.join(root, dir))
    ? fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.endsWith('.js') ? [path.join(dir, e.name)] : [],
      )
    : [];
const files = ['js', 'tools', 'tests'].flatMap(walk).concat(fs.existsSync(path.join(root, 'sw.js')) ? ['sw.js'] : []);
let bad = 0;
for (const file of files) {
  try {
    execFileSync(process.execPath, ['--check', path.join(root, file)], { stdio: 'pipe' });
  } catch (error) {
    bad += 1;
    console.error(`✗ ${file}\n${error.stderr}`);
  }
}
console.log(bad ? `${bad} file(s) with syntax errors` : `✓ ${files.length} files parse`);
process.exit(bad ? 1 : 0);
