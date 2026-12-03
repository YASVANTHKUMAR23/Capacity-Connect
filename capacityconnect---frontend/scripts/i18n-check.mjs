import fs from 'fs';
import path from 'path';

const localesDir = path.resolve(process.cwd(), 'src/i18n/locales');
const enDir = path.join(localesDir, 'en');
const hiDir = path.join(localesDir, 'hi');

function flattenKeys(obj, prefix = '') {
  const keys = {};
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(keys, flattenKeys(v, full));
    } else {
      keys[full] = String(v);
    }
  }
  return keys;
}

function extractPlaceholders(str) {
  const matches = str.match(/\{\{[^}]+\}\}/g) || [];
  return matches.sort().join(',');
}

const enFiles = fs.readdirSync(enDir).filter((f) => f.endsWith('.json'));
let errors = 0;

for (const file of enFiles) {
  const enPath = path.join(enDir, file);
  const hiPath = path.join(hiDir, file);
  if (!fs.existsSync(hiPath)) {
    console.error(`Missing Hindi namespace file: ${file}`);
    errors++;
    continue;
  }
  const enKeys = flattenKeys(JSON.parse(fs.readFileSync(enPath, 'utf8')));
  const hiKeys = flattenKeys(JSON.parse(fs.readFileSync(hiPath, 'utf8')));

  for (const key of Object.keys(enKeys)) {
    if (!(key in hiKeys)) {
      console.error(`[${file}] Missing key in hi: ${key}`);
      errors++;
    } else if (extractPlaceholders(enKeys[key]) !== extractPlaceholders(hiKeys[key])) {
      console.error(`[${file}] Placeholder mismatch for ${key}`);
      errors++;
    }
  }
  for (const key of Object.keys(hiKeys)) {
    if (!(key in enKeys)) {
      console.error(`[${file}] Extra key in hi not in en: ${key}`);
      errors++;
    }
  }
}

if (errors > 0) {
  console.error(`i18n:check failed with ${errors} error(s).`);
  process.exit(1);
}
console.log(`i18n:check passed (${enFiles.length} namespace files verified).`);
