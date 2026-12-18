# 🎬 MovieChoice

**Pick a genre → Bollywood or Hollywood → Movie or Series → get the Top 20, ranked by IMDb rating (high to low), each with a 2–3 line plot.**

Needs only **one free API key (OMDb)**. No TMDB account needed.

## Features

- **21 IMDb genres:** Action, Adventure, Animation, Biography, Comedy, Crime, Documentary, Drama, Family & Kids, Fantasy, History, Horror, Music & Musical, Mystery, Reality TV, Romance, Sci-Fi, Sports, Thriller, War, Western
- **Bollywood** (Hindi, made in India) or **Hollywood** (English-language)
- **Movies or Series**
- **Live IMDb ratings**, sorted high to low. Titles with very few votes are left out.
- **2–3 line plot**, poster, runtime or seasons, age certificate
- Buttons for **IMDb**, **▶ Trailer** (YouTube) and **📺 Watch** (where to stream in India, via JustWatch)
- **♥ Watchlist** saved in your browser, **🎲 Surprise me**, shareable links, mobile friendly

## Setup (3 minutes)

You need **Node.js 18 or newer** ([nodejs.org](https://nodejs.org)).

1. **Get a free OMDb key:** [omdbapi.com/apikey.aspx](https://www.omdbapi.com/apikey.aspx). Choose **FREE**, enter your email, and **click the activation link** in the email OMDb sends you.
2. Rename `.env.example` to `.env` and paste your key:
   ```
   OMDB_API_KEY=your_key_here
   ```
3. Open a terminal in this folder and run:
   ```bash
   npm install
   npm start
   ```
4. Open **http://localhost:3000** 🎉

On the very first start, MovieChoice loads IMDb data for about 750 titles in the background, which takes about a minute. The data is saved in `data/cache.json` for 7 days, so after that everything is instant.

## How it works

- `lib/titles.js` holds the list of titles: about 180 Bollywood movies, 90 Bollywood series, 300 Hollywood movies and 185 Hollywood series.
- For each title, OMDb returns the real **IMDb rating, vote count, IMDb genres, language, plot and poster**.
- When you choose a genre, MovieChoice keeps the titles IMDb lists under that genre, checks they're Bollywood or Hollywood, drops little-known ones, and sorts by IMDb rating.
- Some combinations, like Bollywood Western, have very few titles, so the list is shorter or empty.

### Add more titles

Open `lib/titles.js` and add a line in the right section, for example:
```js
'Stree 2|2024',
```
Use the title and year as shown on IMDb. Delete `data/cache.json` if you want everything refreshed straight away, then restart. If a title isn't found, the terminal prints `Not found on OMDb: ...`, which usually means the spelling differs from IMDb.

## The free OMDb limit

The free plan allows **1,000 requests a day**. The first full load uses about 750–800 requests, and after that the cache means almost none. If you add lots of titles at once, they may load over two days. Titles already loaded keep working.

## Project structure

```
moviechoice/
├── server.js          Express server + API routes
├── lib/
│   ├── titles.js      The list of titles (edit to add more)
│   ├── genres.js      Genres, Bollywood/Hollywood rules, vote thresholds
│   ├── catalog.js     OMDb lookups, ranking, plot trimming
│   └── cache.js       Cache saved to data/cache.json
├── public/            Front end (index.html, styles.css, app.js, logos)
├── .env.example
└── package.json
```

## Deploying (free options)

Render, Railway and Fly.io all run this as-is: start command `npm start`, and add `OMDB_API_KEY` as an environment variable.

## Credits

Ratings, plots and posters come from IMDb via the [OMDb API](https://www.omdbapi.com/). MovieChoice is not affiliated with IMDb. The free OMDb plan is for personal use; get a paid plan if you plan to make money from the site.
