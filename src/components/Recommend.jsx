import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { topRatedMovies, posterUrl, GENRES, NoKeyError } from '../lib/tmdb'

// Greedy genre-diversity: cap how many films of the same primary genre appear,
// so the list isn't a monoculture of one genre (exposure fairness).
function applyDiversity(list, limit, cap = 2) {
  const out = []
  const counts = {}
  for (const m of list) {
    if (out.length >= limit) break
    const g = (m.genre_ids && m.genre_ids[0]) || 0
    if ((counts[g] || 0) >= cap) continue
    counts[g] = (counts[g] || 0) + 1
    out.push(m)
  }
  return out
}

export default function Recommend() {
  const { state, dispatch } = useStore()
  const watched = new Set(Object.keys(state.movies))
  const dismissed = state.dismissed || {}

  const [items, setItems] = useState([])
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('loading')
  const [noKey, setNoKey] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await topRatedMovies(page)
        if (!cancelled) {
          setItems((prev) => (page === 1 ? res : [...prev, ...res]))
          setStatus('idle')
        }
      } catch (e) {
        if (!cancelled) {
          setNoKey(e instanceof NoKeyError)
          setStatus('error')
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [page])

  const suggestions = useMemo(() => {
    const filtered = items.filter(
      (m) => !watched.has(String(m.id)) && !dismissed[String(m.id)],
    )
    filtered.sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0))
    return applyDiversity(filtered, 24)
  }, [items, watched, dismissed])

  const dismissedCount = Object.keys(dismissed).length

  return (
    <div>
      <div className="page-head">
        <h1>For you</h1>
        {dismissedCount > 0 && (
          <button
            className="btn btn-ghost btn-small"
            onClick={() => dispatch({ type: 'CLEAR_DISMISS' })}
          >
            Show {dismissedCount} dismissed again
          </button>
        )}
      </div>
      <p className="compare-tip">
        Diverse picks from the highest-rated films you haven't watched — reasons
        (genre + rating) shown on each card. Not interested? Dismiss it and it
        won't come back.
      </p>

      {noKey && (
        <p className="error-box">
          No TMDB API key found. Add one in <strong>Settings</strong> to load
          recommendations.
        </p>
      )}
      {status === 'error' && !noKey && <p className="error-box">Could not load recommendations.</p>}
      {status === 'loading' && <p className="muted">Loading…</p>}

      <ul className="movie-grid">
        {suggestions.map((m) => {
          const src = posterUrl(m.poster_path, 'w185')
          const genres = (m.genre_ids || [])
            .slice(0, 2)
            .map((g) => GENRES[g])
            .filter(Boolean)
          return (
            <li key={m.id} className="movie-card">
              {src ? (
                <img className="poster" src={src} alt={m.title} loading="lazy" />
              ) : (
                <div className="poster poster-fallback">🎬</div>
              )}
              <span className="movie-title" title={m.title}>
                {m.title}
              </span>
              <span className="muted">
                {(m.release_date || '').slice(0, 4)} · ★{' '}
                {m.vote_average ? m.vote_average.toFixed(1) : '–'}
              </span>
              {genres.length > 0 && (
                <span className="movie-reasons">
                  {genres.map((g) => (
                    <span className="genre-chip" key={g}>
                      {g}
                    </span>
                  ))}
                </span>
              )}
              <button
                className="btn btn-ghost btn-small not-interested"
                onClick={() => dispatch({ type: 'DISMISS_MOVIE', id: String(m.id) })}
              >
                🚫 Not interested
              </button>
            </li>
          )
        })}
      </ul>

      {status === 'idle' && (
        <button className="btn btn-ghost" onClick={() => setPage((p) => p + 1)}>
          Load more
        </button>
      )}
    </div>
  )
}