import { useEffect, useState } from 'react'
import { useStore } from '../lib/store'
import { topRatedMovies, posterUrl, NoKeyError } from '../lib/tmdb'

export default function Recommend() {
  const { state } = useStore()
  const watched = new Set(Object.keys(state.movies))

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

  const suggestions = items.filter((m) => !watched.has(String(m.id)))

  return (
    <div>
      <div className="page-head">
        <h1>For you</h1>
      </div>
      <p className="compare-tip">
        For now: the highest rated movies of all time, minus everything you have
        already watched. Once accounts are live (Supabase), this becomes
        personalized: movies loved by users whose duel history matches yours.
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