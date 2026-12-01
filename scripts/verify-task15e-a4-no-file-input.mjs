/**
 * Task 15e-A4 lint — fail if any file/camera upload input appears in the app shell.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..', 'mobile-app');

const EXT = new Set(['.html', '.js', '.css', '.mjs']);
const FORBIDDEN = [
  { re: /<input\b[^>]*\btype\s*=\s*["']file["']/i, why: 'input type=file' },
  { re: /\btype\s*:\s*["']file["']/i, why: 'type: file' },
  { re: /\bsetAttribute\(\s*["']type["']\s*,\s*["']file["']\s*\)/i, why: 'setAttribute type file' },
  { re: /\bcapture\s*=\s*["'][^"']*["']/i, why: 'capture attribute' },
  { re: /\baccept\s*=\s*["'][^"']*image/i, why: 'accept image upload' },
  { re: /getUserMedia\s*\(/i, why: 'getUserMedia' },
];

const hits = [];

function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    if (name === 'node_modules' || name === '_audit' || name.startsWith('.')) continue;
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) {
      walk(full);
      continue;
    }
    if (!EXT.has(path.extname(name))) continue;
    const text = fs.readFileSync(full, 'utf8');
    for (const { re, why } of FORBIDDEN) {
      if (re.test(text)) {
        hits.push(`${path.relative(root, full)}: ${why}`);
      }
    }
  }
}

walk(root);

if (hits.length) {
  console.error('FAIL verify-task15e-a4-no-file-input');
  for (const h of hits) console.error(`  ${h}`);
  process.exit(1);
}
console.log('OK verify-task15e-a4-no-file-input');
