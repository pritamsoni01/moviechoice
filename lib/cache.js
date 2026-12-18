// Tiny cache: in memory, saved to data/cache.json.
// Expired entries are KEPT (as "stale") so the app never loses data it already has -
// it can show the old value while a fresh one is fetched. Commit data/cache.json when
// deploying so the live site starts with all the data and doesn't use up the OMDb quota.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const FILE = path.join(DIR, 'cache.json');
const store = new Map();
let dirty = false;

try {
  const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  for (const [k, v] of Object.entries(raw)) if (v && 'val' in v) store.set(k, v);
  console.log(`  Loaded ${store.size} saved entries from data/cache.json`);
} catch { /* no cache yet */ }

function save() {
  if (!dirty) return;
  try {
    fs.mkdirSync(DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(Object.fromEntries(store)));
    dirty = false;
  } catch (e) {
    console.warn('Could not save cache:', e.message);
  }
}

setInterval(save, 60_000).unref();
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { save(); process.exit(0); });

export const cache = {
  /** Returns the value, or undefined. With { allowStale: true } expired values are returned too. */
  get(key, { allowStale = false } = {}) {
    const e = store.get(key);
    if (!e) return undefined;
    if (e.exp < Date.now() && !allowStale) return undefined;
    return e.val;
  },
  isStale(key) {
    const e = store.get(key);
    return Boolean(e && e.exp < Date.now());
  },
  set(key, val, ttlMs) {
    store.set(key, { val, exp: Date.now() + ttlMs });
    dirty = true;
  },
  save,
};
