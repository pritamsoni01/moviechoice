// MovieChoice front end: Genre → Bollywood/Hollywood → Movie/Series → Top 20
const app = document.getElementById('app');
const stepper = document.getElementById('stepper');

const INDUSTRIES = {
  bollywood: { name: 'Bollywood', emoji: '🪷', tagline: 'Hindi films & shows from India', colors: ['#ff6a3d', '#c2185b'] },
  hollywood: { name: 'Hollywood', emoji: '🎬', tagline: 'English-language films & shows', colors: ['#5b6cff', '#7b2ff7'] },
};
const TYPES = {
  movie: { name: 'Movies', emoji: '🍿', tagline: 'One evening, one great story', colors: ['#ff5e7e', '#ff9f45'] },
  tv: { name: 'Series', emoji: '📺', tagline: 'Something to binge all week', colors: ['#00b4db', '#3a47d5'] },
};
const LOADING_LINES = [
  'Asking IMDb for the best ones…',
  'Dimming the lights…',
  'Grabbing the popcorn…',
  'Reading the reviews so you don\'t have to…',
  'Sorting from best to great…',
  'First time can take up to a minute, after that it\'s instant…',
];

let genres = [];
let status = { omdb: true };
const listCache = new Map();
let currentList = [];
let loadingTimer = null;

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtVotes = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : String(n || 0));
const typeWord = (t) => (t === 'tv' ? 'Series' : 'Movies');

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2200);
}

// ---------- watchlist (saved in this browser) ----------
const WL_KEY = 'moviechoice.watchlist.v1';
function loadWatchlist() {
  try { return JSON.parse(localStorage.getItem(WL_KEY)) || []; } catch { return []; }
}
let watchlist = loadWatchlist();
function saveWatchlist() {
  try { localStorage.setItem(WL_KEY, JSON.stringify(watchlist)); } catch { /* private mode */ }
  document.getElementById('wlCount').textContent = watchlist.length;
}
const inWatchlist = (id) => watchlist.some((w) => w.id === id);
function toggleWatchlist(item) {
  if (inWatchlist(item.id)) {
    watchlist = watchlist.filter((w) => w.id !== item.id);
    toast('Removed from watchlist');
  } else {
    watchlist.unshift({
      id: item.id, title: item.title, year: item.year, poster: item.poster,
      rating: item.rating, ratingSource: item.ratingSource, imdbUrl: item.imdbUrl || item.tmdbUrl,
    });
    toast('Added to watchlist ♥');
  }
  saveWatchlist();
}

// ---------- stepper ----------
function renderStepper(g, ind, type) {
  const steps = [
    { label: g ? g.name : 'Genre', href: '#/', done: !!g },
    { label: ind ? INDUSTRIES[ind].name : 'Industry', href: g ? `#/g/${g.id}` : null, done: !!ind },
    { label: type ? typeWord(type) : 'Type', href: g && ind ? `#/g/${g.id}/${ind}` : null, done: !!type },
    { label: 'Top 20', href: null, done: false },
  ];
  const current = steps.findIndex((s) => !s.done);
  stepper.innerHTML = steps.map((s, i) => {
    const cls = `step ${s.done ? 'done' : ''} ${i === current ? 'current' : ''}`;
    const inner = `<span class="dot">${s.done ? '✓' : i + 1}</span>${esc(s.label)}`;
    const el = s.done && s.href ? `<a class="${cls}" href="${s.href}">${inner}</a>` : `<span class="${cls}" ${i === current ? 'aria-current="step"' : ''}>${inner}</span>`;
    return el + (i < steps.length - 1 ? '<span class="step-sep" aria-hidden="true">›</span>' : '');
  }).join('');
}

// ---------- views ----------
function viewGenres() {
  renderStepper();
  app.innerHTML = `
    <section class="hero">
      <h1>What are you in the <span class="hl">mood</span> for?</h1>
      <p>Pick a genre and we'll show you the 20 best-rated titles, ranked by IMDb.</p>
    </section>
    <div class="genre-grid">
      ${genres.map((g, i) => `
        <a class="genre-card" href="#/g/${g.id}" style="--c1:${g.colors[0]};--c2:${g.colors[1]};--i:${i}">
          <span class="emoji" aria-hidden="true">${g.emoji}</span>
          <span class="name">${esc(g.name)}</span>
        </a>`).join('')}
    </div>`;
  document.querySelectorAll('.genre-card').forEach((a) => (a.style.textDecoration = 'none'));
}

function choiceCard({ href, emoji, name, tagline, colors, disabled, disabledText }) {
  const body = `
    <span class="big-emoji" aria-hidden="true">${emoji}</span>
    <h3>${esc(name)}</h3>
    <p>${esc(disabled ? disabledText : tagline)}</p>
    ${disabled ? '' : '<span class="go">Let\'s go <span aria-hidden="true">→</span></span>'}`;
  const style = `--c1:${colors[0]};--c2:${colors[1]}`;
  return disabled
    ? `<button class="choice-card" style="${style}" disabled>${body}</button>`
    : `<a class="choice-card" style="${style};text-decoration:none" href="${href}">${body}</a>`;
}

function viewIndustry(g) {
  renderStepper(g);
  app.innerHTML = `
    <a class="back-link" href="#/">← All genres</a>
    <section class="hero">
      <h1>${g.emoji} ${esc(g.name)}, <span class="hl">where from?</span></h1>
      <p>Choose your side of cinema.</p>
    </section>
    <div class="choice-grid">
      ${Object.entries(INDUSTRIES).map(([id, ind]) => choiceCard({ ...ind, href: `#/g/${g.id}/${id}` })).join('')}
    </div>`;
}

function viewType(g, ind) {
  renderStepper(g, ind);
  app.innerHTML = `
    <a class="back-link" href="#/g/${g.id}">← Back</a>
    <section class="hero">
      <h1>${esc(INDUSTRIES[ind].name)} ${esc(g.name)}: <span class="hl">movie or series?</span></h1>
      <p>Quick watch or a long binge?</p>
    </section>
    <div class="choice-grid">
      ${Object.entries(TYPES).map(([id, t]) => choiceCard({
        ...t, href: `#/g/${g.id}/${ind}/${id}`,
        disabled: !g[id], disabledText: `No ${t.name.toLowerCase()} for this genre`,
      })).join('')}
    </div>`;
}

function skeletonCards(n = 6) {
  return Array.from({ length: n }, () => `
    <div class="card skeleton" aria-hidden="true">
      <div class="poster"></div>
      <div class="info">
        <div class="line" style="width:70%;height:20px"></div>
        <div class="line" style="width:40%"></div>
        <div class="line"></div><div class="line"></div><div class="line" style="width:60%"></div>
      </div>
    </div>`).join('');
}

function itemCard(item, i, ratingSource) {
  const saved = inWatchlist(item.id);
  const years = item.endYear && item.endYear !== item.year ? `${item.year}–${item.endYear}` : item.year;
  const chips = [
    item.runtime || null,
    item.seasons ? `${item.seasons} season${item.seasons > 1 ? 's' : ''}` : null,
    item.certificate,
    ...(item.genres || []),
  ].filter(Boolean);
  const poster = item.poster
    ? `<img class="poster" src="${esc(item.poster)}" alt="Poster of ${esc(item.title)}" loading="lazy" width="120" height="180">`
    : `<div class="poster placeholder" aria-hidden="true">🎞️</div>`;
  return `
    <article class="card" id="card-${esc(item.id)}" style="--i:${i}">
      <div class="poster-wrap">
        ${poster}
        <span class="rank r${item.rank}" aria-label="Rank ${item.rank}">#${item.rank}</span>
      </div>
      <div class="info">
        <div class="title-row">
          <h3 class="title">${esc(item.title)} <span class="year">(${esc(years)})</span></h3>
          <div class="rating" aria-label="${ratingSource} rating ${item.rating} out of 10">
            <span class="score"><span class="star">★</span>${Number(item.rating).toFixed(1)}</span>
            <span class="src">${ratingSource} · ${fmtVotes(item.votes)}</span>
          </div>
        </div>
        ${chips.length ? `<div class="meta">${chips.map((c) => `<span class="chip">${esc(c)}</span>`).join('')}</div>` : ''}
        <p class="plot">${esc(item.plot || 'No plot summary available yet.')}</p>
        <div class="actions">
          <button class="mini ${saved ? 'saved' : ''}" data-save="${esc(item.id)}" type="button">${saved ? '♥ Saved' : '♡ Save'}</button>
          ${item.trailer ? `<a class="mini" href="${esc(item.trailer)}" target="_blank" rel="noopener">▶ Trailer</a>` : ''}
          ${item.whereToWatch ? `<a class="mini" href="${esc(item.whereToWatch)}" target="_blank" rel="noopener">📺 Watch</a>` : ''}
          ${item.imdbUrl ? `<a class="mini imdb" href="${esc(item.imdbUrl)}" target="_blank" rel="noopener">IMDb ↗</a>` : ''}
        </div>
      </div>
    </article>`;
}

function setupPanel(code) {
  const bad = code === 'BAD_KEY';
  return `
    <div class="panel">
      <div class="big">🔑</div>
      <h2>${bad ? 'Your OMDb key was rejected' : 'One quick setup step'}</h2>
      <p>MovieChoice needs a free OMDb API key to get IMDb ratings, plots and posters.</p>
      <ol>
        <li>Get a free key at <a href="https://www.omdbapi.com/apikey.aspx" target="_blank" rel="noopener">omdbapi.com</a> (choose <b>FREE</b>).</li>
        <li>Open OMDb's email and <b>click the activation link</b>.</li>
        <li>Copy <code>.env.example</code> to <code>.env</code> and paste the key after <code>OMDB_API_KEY=</code></li>
        <li>Restart with <code>npm start</code> and refresh this page.</li>
      </ol>
    </div>`;
}

async function viewResults(g, ind, type) {
  renderStepper(g, ind, type);
  const heading = `Top 20 ${esc(INDUSTRIES[ind].name)} <span class="hl">${esc(g.name)}</span> ${typeWord(type)}`;
  const back = `<a class="back-link" href="#/g/${g.id}/${ind}">← Back</a>`;
  const key = `${g.id}/${ind}/${type}`;

  let data = listCache.get(key);
  if (!data) {
    let line = 0;
    app.innerHTML = `${back}
      <div class="results-head"><div><h1>${heading}</h1><p class="sub">Ranked by IMDb rating · high to low</p></div></div>
      <p class="loading-msg"><span class="reel">🎞️</span><span id="loadLine">${LOADING_LINES[0]}</span></p>
      <div class="list">${skeletonCards()}</div>`;
    clearInterval(loadingTimer);
    loadingTimer = setInterval(() => {
      const el = document.getElementById('loadLine');
      if (el) el.textContent = LOADING_LINES[++line % LOADING_LINES.length];
    }, 1800);

    try {
      const res = await fetch(`/api/top?genre=${encodeURIComponent(g.id)}&industry=${ind}&type=${type}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(body.error || 'Something went wrong'), { code: body.code });
      data = body;
      listCache.set(key, data);
    } catch (e) {
      clearInterval(loadingTimer);
      if (location.hash !== `#/g/${key}`) return; // user navigated away
      app.innerHTML = back + (e.code === 'NO_KEY' || e.code === 'BAD_KEY'
        ? setupPanel(e.code)
        : `<div class="panel"><div class="big">😵</div><h2>Oops, the projector jammed</h2><p>${esc(e.message)}</p>
           <button class="btn primary" id="retry" type="button">Try again</button></div>`);
      document.getElementById('retry')?.addEventListener('click', () => viewResults(g, ind, type));
      return;
    } finally {
      clearInterval(loadingTimer);
    }
    if (location.hash !== `#/g/${key}`) return;
  }

  const { items, meta } = data;
  currentList = items.map((it) => ({ ...it, ratingSource: meta.ratingSource }));
  const src = meta.ratingSource;

  if (!items.length) {
    app.innerHTML = `${back}<div class="panel"><div class="big">🔎</div><h2>Nothing found here… yet</h2>
      <p>We couldn't find well-rated ${esc(INDUSTRIES[ind].name)} ${esc(g.name.toLowerCase())} ${typeWord(type).toLowerCase()}. Try another combination!</p>
      <a class="btn primary" href="#/">Pick another genre</a></div>`;
    return;
  }

  const notes = [];
  if (meta.partial) notes.push('ℹ️ OMDb\'s daily limit was reached, so some titles may be missing. The full list will be back tomorrow.');
  if (items.length < 20) notes.push(`Only ${items.length} well-known titles exist for this combination, so the list is shorter.`);

  app.innerHTML = `${back}
    <div class="results-head">
      <div>
        <h1>${heading.replace('Top 20', `Top ${items.length}`)}</h1>
        <p class="sub"><span class="badge ${src === 'IMDb' ? '' : 'tmdb'}">★ ${src} rating</span> Ranked high to low</p>
      </div>
      <div class="head-actions">
        <button class="btn primary" id="surprise" type="button">🎲 Surprise me</button>
        <a class="btn" href="#/">↺ New search</a>
      </div>
    </div>
    ${notes.map((n) => `<div class="notice">${n}</div>`).join('')}
    <div class="list">${currentList.map((it, i) => itemCard(it, i, src)).join('')}</div>`;

  document.getElementById('surprise').addEventListener('click', () => {
    const pick = currentList[Math.floor(Math.random() * currentList.length)];
    const el = document.getElementById(`card-${pick.id}`);
    document.querySelectorAll('.card.spotlight').forEach((c) => c.classList.remove('spotlight'));
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => el.classList.add('spotlight'), 350);
    toast(`Tonight: ${pick.title} 🍿`);
  });
}

// ---------- watchlist drawer ----------
const drawer = document.getElementById('drawer');
const backdrop = document.getElementById('drawerBackdrop');
function renderDrawer() {
  const body = document.getElementById('drawerBody');
  if (!watchlist.length) {
    body.innerHTML = `<div class="wl-empty"><div class="big">🎬</div><p>Your watchlist is empty.<br>Tap <b>♡ Save</b> on any title to keep it here.</p></div>`;
    return;
  }
  body.innerHTML = watchlist.map((w) => `
    <div class="wl-item">
      ${w.poster ? `<img src="${esc(w.poster)}" alt="" loading="lazy">` : '<div class="ph">🎞️</div>'}
      <div>
        <h4><a href="${esc(w.imdbUrl)}" target="_blank" rel="noopener">${esc(w.title)}</a></h4>
        <small>${esc(w.year)} · ★ ${Number(w.rating).toFixed(1)} ${esc(w.ratingSource || '')}</small>
      </div>
      <button class="icon-btn" data-remove="${esc(w.id)}" type="button" aria-label="Remove ${esc(w.title)}">✕</button>
    </div>`).join('');
}
function openDrawer() { renderDrawer(); drawer.hidden = false; backdrop.hidden = false; document.getElementById('drawerClose').focus(); }
function closeDrawer() { drawer.hidden = true; backdrop.hidden = true; document.getElementById('watchlistBtn').focus(); }

document.getElementById('watchlistBtn').addEventListener('click', openDrawer);
document.getElementById('drawerClose').addEventListener('click', closeDrawer);
backdrop.addEventListener('click', closeDrawer);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !drawer.hidden) closeDrawer(); });
document.getElementById('drawerBody').addEventListener('click', (e) => {
  const id = e.target.closest('[data-remove]')?.dataset.remove;
  if (!id) return;
  watchlist = watchlist.filter((w) => w.id !== id);
  saveWatchlist();
  renderDrawer();
  const btn = document.querySelector(`[data-save="${CSS.escape(id)}"]`);
  if (btn) { btn.classList.remove('saved'); btn.textContent = '♡ Save'; }
});

app.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-save]');
  if (!btn) return;
  const item = currentList.find((it) => it.id === btn.dataset.save);
  if (!item) return;
  toggleWatchlist(item);
  const saved = inWatchlist(item.id);
  btn.classList.toggle('saved', saved);
  btn.textContent = saved ? '♥ Saved' : '♡ Save';
});

// ---------- router ----------
function route() {
  clearInterval(loadingTimer);
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] !== 'g') return viewGenres();
  const g = genres.find((x) => x.id === parts[1]);
  if (!g) return viewGenres();
  const ind = INDUSTRIES[parts[2]] ? parts[2] : null;
  if (!ind) return viewIndustry(g);
  const type = TYPES[parts[3]] ? parts[3] : null;
  if (!type || !g[type]) return viewType(g, ind);
  return viewResults(g, ind, type);
}

window.addEventListener('hashchange', () => {
  route();
  window.scrollTo({ top: 0 });
  app.focus({ preventScroll: true });
});

async function init() {
  saveWatchlist();
  try {
    [genres, status] = await Promise.all([
      fetch('/api/genres').then((r) => r.json()),
      fetch('/api/status').then((r) => r.json()),
    ]);
  } catch {
    app.innerHTML = `<div class="panel"><div class="big">🔌</div><h2>Can't reach the MovieChoice server</h2><p>Make sure it's running with <code>npm start</code>, then refresh.</p></div>`;
    return;
  }
  if (!status.omdb) {
    renderStepper();
    app.innerHTML = setupPanel('NO_KEY');
    return;
  }
  route();
}
init();
