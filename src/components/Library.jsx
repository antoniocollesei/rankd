import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { CATEGORIES, CATEGORY_LABELS } from '../lib/bt'
import {
  searchMovies,
  movieDetails,
  posterUrl,
  toMovie,
  NoKeyError,
} from '../lib/tmdb'
import BulkImport from './BulkImport'

function AddMovieOverlay({ onClose }) {
  const { dispatch } = useStore()
  const timer = useRef(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [status, setStatus] = useState('idle') // idle | loading | error | nokey
  const [picked, setPicked] = useState(null) // TMDB search item awaiting category
  const [detail, setDetail] = useState(null) // fetched details (plot + cast)
  const [detailStatus, setDetailStatus] = useState('idle') // idle | loading | error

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
    setDetail(null)
    setDetailStatus('loading')
    movieDetails(item.id)
      .then((d) => {
        setDetail(d)
        setDetailStatus('idle')
      })
      .catch(() => setDetailStatus('error'))
  }

  function confirmAdd(category) {
    dispatch({ type: 'ADD_MOVIE', movie: toMovie(picked, category) })
    setPicked(null)
    setDetail(null)
  }

  const cast = (detail?.credits?.cast || []).slice(0, 8)

  return (
    <div className="overlay" onClick={onClose}>
      <div className="overlay-panel" onClick={(e) => e.stopPropagation()}>
        <div className="overlay-head">
          <h2>Add a movie you have watched</h2>
          <button className="btn btn-ghost" onClick={onClose}>✕</button>
        </div>

        {picked ? (
          <div className="movie-detail">
            <div className="movie-detail-top">
              {posterUrl(picked.poster_path, 'w185') ? (
                <img
                  className="movie-detail-poster"
                  src={posterUrl(picked.poster_path, 'w185')}
                  alt=""
                />
              ) : (
                <div className="movie-detail-poster poster-fallback">🎬</div>
              )}
              <div className="movie-detail-info">
                <h3>
                  {detail?.title || picked.title}{' '}
                  <span className="muted">
                    ({(detail?.release_date || picked.release_date || '').slice(0, 4)})
                  </span>
                </h3>
                {detailStatus === 'loading' && <p className="muted">Loading details…</p>}
                {detailStatus === 'error' && (
                  <p className="muted">Could not load full details.</p>
                )}
                {detail?.overview && (
                  <p className="movie-detail-plot">{detail.overview}</p>
                )}
                {cast.length > 0 && (
                  <div className="movie-cast">
                    <span className="movie-cast-label">Top cast</span>
                    <div className="movie-cast-list">
                      {cast.map((a) => (
                        <span className="cast-chip" key={a.cast_id || a.id}>
                          {a.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="pick-category">
              <p>
                <strong>Add to your watched list</strong> — first verdict:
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
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('added')

  const SORTERS = {
    added: (a, b) => (b.addedAt || 0) - (a.addedAt || 0),
    'title-asc': (a, b) => (a.title || '').localeCompare(b.title || ''),
    'title-desc': (a, b) => (b.title || '').localeCompare(a.title || ''),
    'year-desc': (a, b) => (b.year || '').localeCompare(a.year || ''),
    'year-asc': (a, b) => (a.year || '').localeCompare(b.year || ''),
  }

  const movies = useMemo(() => {
    let list = Object.values(state.movies)
    if (filter !== 'all') list = list.filter((m) => m.category === filter)
    const q = query.trim().toLowerCase()
    if (q) list = list.filter((m) => (m.title || '').toLowerCase().includes(q))
    return [...list].sort(SORTERS[sort] || SORTERS.added)
  }, [state.movies, filter, query, sort])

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

      <div className="library-toolbar">
        <input
          className="search-input"
          type="text"
          placeholder="Search your movies…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className="cat-select" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="added">Recently added</option>
          <option value="title-asc">Title A→Z</option>
          <option value="title-desc">Title Z→A</option>
          <option value="year-desc">Year newest</option>
          <option value="year-asc">Year oldest</option>
        </select>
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