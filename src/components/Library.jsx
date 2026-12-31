import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { CATEGORIES, CATEGORY_LABELS } from '../lib/bt'
import {
  searchMovies,
  posterUrl,
  NoKeyError,
} from '../lib/tmdb'
import BulkImport from './BulkImport'

function AddMovieOverlay({ onClose }) {
  const { dispatch } = useStore()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [status, setStatus] = useState('idle') // idle | loading | error | nokey
  const [picked, setPicked] = useState(null) // TMDB item awaiting category

  useEffect(() => {
    clearTimeout(timer.current)
    if (query.trim().length < 2) {
      setResults([])
      setStatus('idle')
      return
    }
    timer.current = setTimeout(async () => {
      setStatus('loading')
      try {
        const res = await searchMovies(query.trim())
        setResults(res)
        setStatus('idle')
      } catch (e) {
        setStatus(e instanceof NoKeyError ? 'nokey' : 'error')
      }
    }, 400)
    return () => clearTimeout(timer.current)
  }, [query])

  function choose(item) {
    setPicked(item)
  }

  function confirmAdd(category) {
    dispatch({ type: 'ADD_MOVIE', movie: toMovie(picked, category) })
    setPicked(null)
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="overlay-panel" onClick={(e) => e.stopPropagation()}>
        <div className="overlay-head">
          <h2>Add a movie you have watched</h2>
          <button className="btn btn-ghost" onClick={onClose}>✕</button>
        </div>

        {picked ? (
          <div className="pick-category">
            <p>
              <strong>{picked.title}</strong> — how did you like it?
              <br />
              <span className="muted">
                This is only a starting point (a prior); duels will refine it.
              </span>
            </p>
            <div className="category-buttons">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  className={`btn cat-btn cat-${cat}`}
                  onClick={() => confirmAdd(cat)}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
            <button className="btn btn-ghost" onClick={() => setPicked(null)}>
              ← Back to search
            </button>
          </div>
        ) : (
          <>
            <input
              className="search-input"
              type="text"
              placeholder="Search a movie title…"
              value={query}
              autoFocus
              onChange={(e) => setQuery(e.target.value)}
            />
            {status === 'nokey' && (
              <p className="error-box">
                No TMDB API key found. Add one in <strong>Settings</strong> (or
                set <code className="mono">VITE_TMDB_API_KEY</code> at build time), then retry.
              </p>
            )}
            {status === 'error' && (
              <p className="error-box">Search failed. Try again.</p>
            )}
            <ul className="search-results">
              {results.map((item) => {
                const src = posterUrl(item.poster_path, 'w92')
                return (
                  <li key={item.id}>
                    <button onClick={() => choose(item)}>
                      {src ? (
                        <img src={src} alt="" loading="lazy" />
                      ) : (
                        <span className="mini-fallback">🎬</span>
                      )}
                      <span className="search-item-title">
                        {item.title}
                        <span className="muted">
                          {' '}
                          {(item.release_date || '').slice(0, 4)}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}

export default function Library() {
  const { state, dispatch } = useStore()
  const [showAdd, setShowAdd] = useState(false)
  const [showBulk, setShowBulk] = useState(false)
  const [filter, setFilter] = useState('all')

  const movies = useMemo(() => {
    const list = Object.values(state.movies)
    list.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
    return filter === 'all' ? list : list.filter((m) => m.category === filter)
  }, [state.movies, filter])

  return (
    <div>
      <div className="page-head">
        <h1>My movies</h1>
        <div className="action-group">
          <button className="btn btn-ghost" onClick={() => setShowBulk(true)}>
            Import List
          </button>
          <button className="btn btn-primary" onClick={() => setShowAdd(true)}>
            + Add movie
          </button>
        </div>
      </div>

      <div className="filter-row">
        {['all', ...CATEGORIES].map((cat) => (
          <button
            key={cat}
            className={`chip ${filter === cat ? 'chip-active' : ''}`}
            onClick={() => setFilter(cat)}
          >
            {cat === 'all' ? 'All' : CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>

      {movies.length === 0 ? (
        <div className="empty-state">
          <h2>No movies here yet</h2>
          <p>
            Add movies you have watched and give them a first verdict:
            loved, okay, or disliked. Duels will take it from there.
          </p>
        </div>
      ) : (
        <ul className="movie-grid">
          {movies.map((m) => {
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
                {m.year && <span className="muted">{m.year}</span>}
                <select
                  className={`cat-select cat-${m.category}`}
                  value={m.category}
                  onChange={(e) =>
                    dispatch({
                      type: 'SET_CATEGORY',
                      id: m.id,
                      category: e.target.value,
                    })
                  }
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
                <button
                  className="btn btn-ghost btn-small"
                  onClick={() => {
                    if (confirm(`Remove "${m.title}" from your library?`)) {
                      dispatch({ type: 'REMOVE_MOVIE', id: m.id })
                    }
                  }}
                >
                  Remove
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {showAdd && <AddMovieOverlay onClose={() => setShowAdd(false)} />}
      {showBulk && <BulkImport onClose={() => setShowBulk(false)} />}
    </div>
  )
}