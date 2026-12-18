// Builds a "Top 20" list using only OMDb (IMDb data):
//  1. Every title in lib/titles.js is looked up on OMDb once (cached for 7 days)
//  2. OMDb returns the IMDb rating, vote count, IMDb genres, language, plot and poster
//  3. We keep titles in the chosen genre + industry, drop little-known ones,
//     and sort by IMDb rating, high to low
import { cache } from './cache.js';
import { INDUSTRIES } from './genres.js';
import { TITLES } from './titles.js';

const DAY = 86_400_000;
const LIST_SIZE = 20;
const CONCURRENCY = 5;

export const hasOmdb = () => Boolean(process.env.OMDB_API_KEY?.trim());

// When OMDb refuses the key or the daily limit is hit, stop calling it for a while
const pause = { until: 0, reason: null };
export const omdbProblem = () => (Date.now() < pause.until ? pause.reason : null);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Free OMDb plan = 1,000 requests/day. Background refreshes of old data stop at this many,
// leaving room for new titles.
const DAILY_REFRESH_BUDGET = 600;
const usage = { day: '', calls: 0 };
function today() {
  const d = new Date().toISOString().slice(0, 10);
  if (usage.day !== d) { usage.day = d; usage.calls = 0; }
  return usage;
}
const canRefresh = () => today().calls < DAILY_REFRESH_BUDGET && !omdbProblem();

async function omdb(params) {
  if (Date.now() < pause.until) return null;
  const url = new URL('https://www.omdbapi.com/');
  url.searchParams.set('apikey', process.env.OMDB_API_KEY.trim());
  for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      today().calls++;
      const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
      const d = await res.json().catch(() => null);
      if (!d) throw new Error(`OMDb HTTP ${res.status}`);
      if (d.Response === 'False' && /limit/i.test(d.Error || '')) {
        pause.until = Date.now() + 60 * 60_000;
        pause.reason = 'LIMIT';
        console.warn('OMDb daily limit reached - pausing for an hour.');
        return null;
      }
      if (d.Response === 'False' && /api key/i.test(d.Error || '')) {
        pause.until = Date.now() + 60_000;
        pause.reason = 'BAD_KEY';
        console.warn(`OMDb: ${d.Error} Check OMDB_API_KEY (and click the activation link in OMDb's email).`);
        return null;
      }
      return d;
    } catch (e) {
      if (attempt === 2) { console.warn('OMDb request failed:', e.message); return null; }
      await sleep(600 * (attempt + 1));
    }
  }
  return null;
}

const list = (s) => (s && s !== 'N/A' ? s.split(',').map((x) => x.trim()).filter(Boolean) : []);
const num = (s) => {
  const n = parseFloat(String(s ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};
const na = (s) => (s && s !== 'N/A' ? s : null);

function normalize(d) {
  return {
    imdbId: d.imdbID,
    title: d.Title,
    year: d.Year,
    rating: num(d.imdbRating),
    votes: num(d.imdbVotes) || 0,
    genres: list(d.Genre),
    languages: list(d.Language),
    countries: list(d.Country),
    plot: na(d.Plot),
    poster: na(d.Poster),
    runtime: na(d.Runtime),
    seasons: num(d.totalSeasons),
    certificate: na(d.Rated),
  };
}

const inflight = new Map();
const LOOKUP_VERSION = 3; // older "not found" results are retried with the smarter search below

// Shorter versions of a title to search with: "Mumbai Diaries 26/11" -> "Mumbai Diaries", etc.
function searchQueries(title) {
  const clean = title.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  const beforeColon = title.split(/[:\-–(]/)[0].trim();
  const words = clean.split(' ');
  return [...new Set([clean, beforeColon, words.slice(0, 2).join(' '), words[0]])].filter((q) => q.length >= 3);
}

// Fallback: OMDb search, then pick the result whose year matches
async function searchById(title, year, omdbType) {
  const y = parseInt(year, 10);
  for (const q of searchQueries(title)) {
    const s = await omdb({ s: q, type: omdbType });
    if (!s) return null;
    if (s.Response !== 'True') continue;
    const match = s.Search.find((r) => Math.abs(parseInt(r.Year, 10) - y) <= 1);
    if (match) return omdb({ i: match.imdbID, plot: 'full' });
  }
  return { Response: 'False' };
}

function lookup(entry, omdbType) {
  const ck = `omdb:v2:${omdbType}:${entry}`;
  const hit = cache.get(ck, { allowStale: true });
  if (hit !== undefined) {
    const needsUpdate = cache.isStale(ck) || (hit.missing && hit.v !== LOOKUP_VERSION);
    // Old data is still shown instantly; a fresh copy is fetched quietly if the budget allows
    if (needsUpdate && canRefresh() && !inflight.has(ck)) fetchTitle(entry, omdbType, ck, hit).catch(() => {});
    return Promise.resolve(hit);
  }
  if (inflight.has(ck)) return inflight.get(ck);
  return fetchTitle(entry, omdbType, ck, null);
}

function fetchTitle(entry, omdbType, ck, previous) {

  const p = (async () => {
    // Entry format: "Title|Year" or "Title|Year|Title as listed on IMDb"
    const [title, year, imdbTitle] = entry.split('|');
    const name = imdbTitle || title;
    let d = await omdb({ t: name, y: year, type: omdbType, plot: 'full' });
    if (d && d.Response === 'False') d = await omdb({ t: name, type: omdbType, plot: 'full' }); // year off by one?
    if (d && d.Response === 'False') d = await searchById(name, year, omdbType); // different spelling?
    if (!d) return previous; // network problem or paused: keep what we had
    const val = d.Response === 'True' ? { ...normalize(d), title } : { missing: true, v: LOOKUP_VERSION }; // show the familiar name
    if (val.missing && previous && !previous.missing) return previous; // don't lose a title on a hiccup
    if (val.missing) console.warn(`Not found on OMDb: ${entry} (${omdbType}) - skipped`);
    cache.set(ck, val, val.missing ? 7 * DAY : 14 * DAY);
    return val;
  })().finally(() => inflight.delete(ck));

  inflight.set(ck, p);
  return p;
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    })
  );
  return out;
}

/** Looks up every title for one industry + type (fast after the first time). */
export async function loadPool(industryId, type) {
  const entries = [...new Set(TITLES[industryId][type])];
  const omdbType = type === 'tv' ? 'series' : 'movie';
  const records = await mapLimit(entries, CONCURRENCY, (e) => lookup(e, omdbType).catch(() => null));
  const seen = new Set();
  return records.filter((r) => {
    if (!r || r.missing || !r.rating || seen.has(r.imdbId)) return false;
    seen.add(r.imdbId);
    return true;
  });
}

// ---------- plot: 2-3 sentences ----------
export function shortPlot(text, maxSentences = 3, maxChars = 300) {
  if (!text) return '';
  const clean = text.replace(/\s+/g, ' ').trim();
  const sentences = clean.match(/[^.!?]+[.!?]+["'”’)\]]*|[^.!?]+$/g) || [clean];
  let out = '';
  let count = 0;
  for (const s of sentences) {
    const next = (out + ' ' + s.trim()).trim();
    if (out && next.length > maxChars) break;
    out = next;
    if (++count >= maxSentences) break;
  }
  if (out.length > maxChars) out = out.slice(0, maxChars).replace(/\s+\S*$/, '') + '…';
  return out;
}

// ---------- main ----------
export async function getTopList(genre, industryId, type) {
  const ind = INDUSTRIES[industryId];
  const pool = await loadPool(industryId, type);

  if (!pool.length && omdbProblem()) {
    const err = new Error(omdbProblem());
    err.code = omdbProblem();
    throw err;
  }

  const candidates = pool.filter(
    (r) => ind.belongs(r) && r.genres.some((g) => genre.match.includes(g))
  );

  // Keep well-known titles; relax the bar only if the genre is small
  const minVotes = ind.minVotes[type];
  let picked = [];
  for (const bar of [minVotes, minVotes / 5, minVotes / 25, 0]) {
    picked = candidates.filter((r) => r.votes >= bar);
    if (picked.length >= LIST_SIZE) break;
  }
  picked.sort((a, b) => b.rating - a.rating || b.votes - a.votes);

  const items = picked.slice(0, LIST_SIZE).map((r, i) => {
    const q = encodeURIComponent(`${r.title} ${String(r.year).slice(0, 4)}`);
    return {
      rank: i + 1,
      id: r.imdbId,
      title: r.title,
      year: r.year,
      poster: r.poster,
      rating: r.rating,
      votes: r.votes,
      plot: shortPlot(r.plot),
      runtime: type === 'movie' ? r.runtime : null,
      seasons: type === 'tv' ? r.seasons : null,
      certificate: r.certificate,
      genres: r.genres.slice(0, 3),
      imdbUrl: `https://www.imdb.com/title/${r.imdbId}/`,
      trailer: `https://www.youtube.com/results?search_query=${q}+trailer`,
      whereToWatch: `https://www.justwatch.com/in/search?q=${encodeURIComponent(r.title)}`,
    };
  });

  return {
    items,
    meta: {
      genre: genre.name,
      industry: ind.name,
      type,
      ratingSource: 'IMDb',
      partial: Boolean(omdbProblem()),
      generatedAt: new Date().toISOString(),
    },
  };
}

/** Fills the cache in the background so the first visitor doesn't wait. */
export async function warmUp() {
  for (const industryId of Object.keys(TITLES)) {
    for (const type of ['movie', 'tv']) {
      if (omdbProblem()) return;
      const t0 = Date.now();
      const pool = await loadPool(industryId, type);
      console.log(`  ✓ ${industryId} ${type === 'tv' ? 'series' : 'movies'}: ${pool.length} titles ready (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
    }
  }
}
