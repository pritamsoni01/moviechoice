// Genres use IMDb's own genre names, exactly as OMDb returns them.
// `match` = which IMDb genres count; `movie` / `tv` = whether the option is offered.

const RAW = [
  { id: 'action', name: 'Action', emoji: '💥', colors: ['#ff5e62', '#ff9966'], match: ['Action'] },
  { id: 'adventure', name: 'Adventure', emoji: '🧭', colors: ['#f7971e', '#ffd200'], match: ['Adventure'] },
  { id: 'animation', name: 'Animation', emoji: '🎨', colors: ['#ff6fd8', '#3813c2'], match: ['Animation'] },
  { id: 'biography', name: 'Biography', emoji: '📖', colors: ['#c79081', '#dfa579'], match: ['Biography'] },
  { id: 'comedy', name: 'Comedy', emoji: '😂', colors: ['#fddb92', '#f6a04d'], match: ['Comedy'] },
  { id: 'crime', name: 'Crime', emoji: '🕵️', colors: ['#434343', '#8e2de2'], match: ['Crime'] },
  { id: 'documentary', name: 'Documentary', emoji: '🎥', colors: ['#56ab2f', '#a8e063'], match: ['Documentary'] },
  { id: 'drama', name: 'Drama', emoji: '🎭', colors: ['#8e2de2', '#4a00e0'], match: ['Drama'] },
  { id: 'family', name: 'Family & Kids', emoji: '👨‍👩‍👧', colors: ['#43cea2', '#185a9d'], match: ['Family'] },
  { id: 'fantasy', name: 'Fantasy', emoji: '🧙', colors: ['#a18cd1', '#fbc2eb'], match: ['Fantasy'] },
  { id: 'history', name: 'History', emoji: '🏛️', colors: ['#b79891', '#94716b'], match: ['History'] },
  { id: 'horror', name: 'Horror', emoji: '👻', colors: ['#200122', '#6f0000'], match: ['Horror'] },
  { id: 'music', name: 'Music & Musical', emoji: '🎵', colors: ['#fc466b', '#3f5efb'], match: ['Music', 'Musical'] },
  { id: 'mystery', name: 'Mystery', emoji: '🔍', colors: ['#2c3e50', '#4ca1af'], match: ['Mystery'] },
  { id: 'reality', name: 'Reality TV', emoji: '📺', colors: ['#ee0979', '#ff6a00'], match: ['Reality-TV', 'Game-Show'], movie: false },
  { id: 'romance', name: 'Romance', emoji: '💕', colors: ['#ff758c', '#ff7eb3'], match: ['Romance'] },
  { id: 'scifi', name: 'Sci-Fi', emoji: '🚀', colors: ['#00c6ff', '#0072ff'], match: ['Sci-Fi'] },
  { id: 'sports', name: 'Sports', emoji: '🏏', colors: ['#11998e', '#38ef7d'], match: ['Sport'] },
  { id: 'thriller', name: 'Thriller', emoji: '😱', colors: ['#141e30', '#243b55'], match: ['Thriller'] },
  { id: 'war', name: 'War', emoji: '🎖️', colors: ['#3e5151', '#decba4'], match: ['War'] },
  { id: 'western', name: 'Western', emoji: '🤠', colors: ['#c94b4b', '#4b134f'], match: ['Western'] },
];

export const GENRES = RAW.map((g) => ({ movie: true, tv: true, ...g }));

export const INDUSTRIES = {
  bollywood: {
    name: 'Bollywood',
    // Hindi-language and made in India
    belongs: (r) => r.languages.includes('Hindi') && r.countries.includes('India'),
    // Minimum IMDb votes (relaxed automatically if a genre is small)
    minVotes: { movie: 3000, tv: 500 },
  },
  hollywood: {
    name: 'Hollywood',
    // English is the main language
    belongs: (r) => r.languages[0] === 'English',
    minVotes: { movie: 25000, tv: 5000 },
  },
};

export const TYPES = ['movie', 'tv'];
