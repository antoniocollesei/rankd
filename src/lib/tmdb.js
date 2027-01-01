// Thin TMDB API client. The v3 key is read from the build-time env var or,
// as a fallback (handy for static deploys), from a key pasted in Settings.

const BASE = 'https://api.themoviedb.org/3'
const IMG = 'https://image.tmdb.org/t/p'
const KEY_STORAGE = 'rankd.tmdbKey'

export function getApiKey() {
  return (
    import.meta.env.VITE_TMDB_API_KEY ||
    localStorage.getItem(KEY_STORAGE) ||
    ''
  )
}

export function setApiKey(key) {
  if (key) localStorage.setItem(KEY_STORAGE, key)
  else localStorage.removeItem(KEY_STORAGE)
}

export class NoKeyError extends Error {
  constructor() {
    super('No TMDB API key configured')
    this.name = 'NoKeyError'
  }
}

export async function tmdb(path, params = {}) {
  const key = getApiKey()
  if (!key) throw new NoKeyError()
  const url = new URL(BASE + path)
  url.searchParams.set('api_key', key)
  url.searchParams.set('language', 'en-US')
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`TMDB request failed (${res.status})`)
  return res.json()
}

export function posterUrl(path, size = 'w342') {
  return path ? `${IMG}/${size}${path}` : null
}

/** Search the movie catalog. Returns raw TMDB result items. */
export async function searchMovies(query, year) {
  const data = await tmdb('/search/movie', { query, ...(year ? { year } : {}) })
  return data.results || []
}

/**
 * Full details for one movie, including credits (plot + cast).
 * @param {number|string} id TMDB movie id
 */
export async function movieDetails(id) {
  return tmdb(`/movie/${id}`, { append_to_response: 'credits' })
}

/** TMDB genre id -> name (for reason chips / diversity). */
export const GENRES = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime',
  99: 'Documentary', 18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History',
  27: 'Horror', 10402: 'Music', 9648: 'Mystery', 10749: 'Romance',
  878: 'Sci-Fi', 10770: 'TV Movie', 53: 'Thriller', 10752: 'War', 37: 'Western',
}

/** Highest rated movies of all time (used for "For you" recommendations). */
export async function topRatedMovies(page = 1) {
  const data = await tmdb('/movie/top_rated', { page })
  return data.results || []
}

/**
 * Normalize a TMDB movie item into our internal movie shape.
 * @param {Object} item        raw TMDB movie result
 * @param {string} category    one of CATEGORIES ('good' | 'meh' | 'bad')
 * @param {number} [prior]     optional continuous prior score in [0, 1] used
 *                             to seed the initial draft leaderboard
 */
export function toMovie(item, category, prior) {
  return {
    id: String(item.id),
    title: item.title || item.original_title || 'Unknown title',
    year: (item.release_date || '').slice(0, 4),
    poster_path: item.poster_path || null,
    genre_ids: item.genre_ids || undefined,
    category,
    prior: typeof prior === 'number' ? prior : undefined,
    addedAt: Date.now(),
  }
}