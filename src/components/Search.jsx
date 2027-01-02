import { useEffect, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { CATEGORIES, CATEGORY_LABELS } from '../lib/bt'
import {
  searchMovies,
  movieDetails,
  posterUrl,
  toMovie,
  NoKeyError,
} from '../lib/tmdb'
import { searchUsers } from '../lib/social'
import Profile from './Profile'

export default function Search() {
  const { dispatch } = useStore()
  const timer = useRef(null)
  const [mode, setMode] = useState('movies') // 'movies' | 'people'
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [users, setUsers] = useState([])
  const [status, setStatus] = useState('idle')
  const [picked, setPicked] = useState(null)
  const [detail, setDetail] = useState(null)
  const [detailStatus, setDetailStatus] = useState('idle')
  const [added, setAdded] = useState(false)
  const [viewUser, setViewUser] = useState(null)

  // movie search (debounced)
  useEffect(() => {
    if (mode !== 'movies') return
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
  }, [query, mode])

  // people search (debounced)
  useEffect(() => {
    if (mode !== 'people') return
    clearTimeout(timer.current)
    if (query.trim().length < 2) {
      setUsers([])
      return
    }
    timer.current = setTimeout(async () => {
      try {
        setUsers(await searchUsers(query.trim()))
      } catch {
        setUsers([])
      }
    }, 400)
    return () => clearTimeout(timer.current)
  }, [query, mode])

  function choose(item) {
    setPicked(item)
    setDetail(null)
    setDetailStatus('loading')
    setAdded(false)
    movieDetails(item.id)
      .then((d) => {
        setDetail(d)
        setDetailStatus('idle')
      })
      .catch(() => setDetailStatus('error'))
  }

  function confirmAdd(category) {
    dispatch({ type: 'ADD_MOVIE', movie: toMovie(detail || picked, category) })
    setAdded(true)
  }

  const genres = (detail?.genres || []).slice(0, 3).map((g) => g.name)
  const cast = (detail?.credits?.cast || []).slice(0, 8)

  return (
    <div>
      <div className="page-head">
        <h1>Search</h1>
      </div>
      <p className="compare-tip">
        {mode === 'movies'
          ? 'Look up any film in TMDB, read its info, and add it to your list.'
          : 'Find other Rankd users by username and follow them.'}
      </p>

      <div className="mode-toggle">
        <button className={`chip ${mode === 'movies' ? 'chip-active' : ''}`} onClick={() => setMode('movies')}>
          Movies
        </button>
        <button className={`chip ${mode === 'people' ? 'chip-active' : ''}`} onClick={() => setMode('people')}>
          People
        </button>
      </div>

      <input
        className="search-input"
        type="text"
        placeholder={mode === 'movies' ? 'Search a movie title…' : 'Search a username…'}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {mode === 'people' ? (
        <ul className="search-results" style={{ marginTop: 14 }}>
          {users.map((u) => (
            <li key={u.user_id}>
              <button onClick={() => setViewUser(u.user_id)}>
                <span className="mini-fallback">{(u.username[0] || '?').toUpperCase()}</span>
                <span className="search-item-title">@{u.username}</span>
              </button>
            </li>
          ))}
          {query.trim().length >= 2 && users.length === 0 && (
            <p className="muted">No users found.</p>
          )}
        </ul>
      ) : (
        <>
          {status === 'nokey' && (
            <p className="error-box">
              No TMDB API key found. Add one in <strong>Settings</strong>.
            </p>
          )}
          {status === 'error' && <p className="error-box">Search failed. Try again.</p>}

          {picked ? (
            <div className="movie-detail" style={{ marginTop: 18 }}>
              <div className="movie-detail-top">
                {posterUrl(picked.poster_path, 'w185') ? (
                  <img className="movie-detail-poster" src={posterUrl(picked.poster_path, 'w185')} alt="" />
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
                  {detailStatus === 'error' && <p className="muted">Could not load details.</p>}
                  {genres.length > 0 && (
                    <div className="movie-reasons" style={{ padding: '6px 0' }}>
                      {genres.map((g) => (
                        <span className="genre-chip" key={g}>{g}</span>
                      ))}
                    </div>
                  )}
                  {detail?.overview && <p className="movie-detail-plot">{detail.overview}</p>}
                  {cast.length > 0 && (
                    <div className="movie-cast">
                      <span className="movie-cast-label">Top cast</span>
                      <div className="movie-cast-list">
                        {cast.map((a) => (
                          <span className="cast-chip" key={a.cast_id || a.id}>{a.name}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="pick-category">
                {added ? (
                  <p className="login-sent">✓ Added to your list.</p>
                ) : (
                  <>
                    <p><strong>Add to your watched list</strong></p>
                    <div className="category-buttons">
                      {CATEGORIES.map((cat) => (
                        <button key={cat} className={`btn cat-btn cat-${cat}`} onClick={() => confirmAdd(cat)}>
                          {CATEGORY_LABELS[cat]}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                <button className="btn btn-ghost" onClick={() => setPicked(null)}>
                  ← Back to search
                </button>
              </div>
            </div>
          ) : (
            <ul className="search-results" style={{ marginTop: 14 }}>
              {results.map((item) => {
                const src = posterUrl(item.poster_path, 'w92')
                return (
                  <li key={item.id}>
                    <button onClick={() => choose(item)}>
                      {src ? <img src={src} alt="" loading="lazy" /> : <span className="mini-fallback">🎬</span>}
                      <span className="search-item-title">
                        {item.title}{' '}
                        <span className="muted">{(item.release_date || '').slice(0, 4)}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      {viewUser && <Profile userId={viewUser} onClose={() => setViewUser(null)} />}
    </div>
  )
}