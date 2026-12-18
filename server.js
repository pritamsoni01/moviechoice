import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GENRES, INDUSTRIES, TYPES } from './lib/genres.js';
import { getTopList, hasOmdb, omdbProblem, warmUp } from './lib/catalog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));

app.get('/api/status', (req, res) => {
  res.json({ omdb: hasOmdb(), problem: omdbProblem() });
});

app.get('/api/genres', (req, res) => {
  res.json(GENRES.map(({ id, name, emoji, colors, movie, tv }) => ({ id, name, emoji, colors, movie, tv })));
});

const MESSAGES = {
  BAD_KEY: 'OMDb rejected your API key. Check OMDB_API_KEY in .env, and make sure you clicked the activation link in OMDb\'s email.',
  LIMIT: 'OMDb\'s free daily limit (1,000 requests) is used up. Titles already loaded still work. Try again tomorrow.',
};

app.get('/api/top', async (req, res) => {
  const { genre, industry, type } = req.query;
  const g = GENRES.find((x) => x.id === genre);
  if (!g || !INDUSTRIES[industry] || !TYPES.includes(type)) {
    return res.status(400).json({ error: 'That choice doesn\'t look right. Please start again.' });
  }
  if (!g[type]) {
    return res.status(400).json({ error: `${g.name} is only available for ${type === 'tv' ? 'movies' : 'series'}.` });
  }
  if (!hasOmdb()) return res.status(503).json({ error: 'OMDB_API_KEY is missing.', code: 'NO_KEY' });

  try {
    const data = await getTopList(g, industry, type);
    res.set('Cache-Control', 'public, max-age=600');
    res.json(data);
  } catch (e) {
    console.error(`[top ${genre}/${industry}/${type}]`, e.message);
    res.status(503).json({
      error: MESSAGES[e.code] || 'Couldn\'t load titles right now. Please try again in a moment.',
      code: e.code || 'UPSTREAM',
    });
  }
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

app.listen(PORT, () => {
  console.log(`\n  🎬 MovieChoice is running at http://localhost:${PORT}\n`);
  if (!hasOmdb()) {
    console.warn('  ⚠️  OMDB_API_KEY is missing - add it to .env (see README.md)\n');
    return;
  }
  console.log('  Loading IMDb data in the background (first run takes about a minute)…');
  warmUp().catch((e) => console.warn('Warm-up stopped:', e.message));
});
