import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { useAuth } from '../lib/auth'
import { computeRatings } from '../lib/bt'
import { GENRES, posterUrl } from '../lib/tmdb'
import { rankingConsistency } from '../lib/evaluate'

export default function Profile() {
  const { state } = useStore()
  const { user, updateUsername } = useAuth()
  const { movies, comparisons } = state

  const [name, setName] = useState(
    () =>
      user?.user_metadata?.username ||
      localStorage.getItem('rankd.username') ||
      '',
  )
  const [saved, setSaved] = useState(false)

  const displayName =
    user?.user_metadata?.username ||
    localStorage.getItem('rankd.username') ||
    user?.email ||
    'You'

  function saveName() {
    const v = name.trim()
    localStorage.setItem('rankd.username', v)
    if (user) updateUsername(v)
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  const { ratings } = useMemo(
    () => computeRatings(movies, comparisons),
    [movies, comparisons],
  )
  const consistency = useMemo(
    () => rankingConsistency(comparisons, ratings),
    [comparisons, ratings],
  )

  const top = useMemo(
    () =>
      Object.keys(movies)
        .sort((a, b) => ratings[b] - ratings[a])
        .slice(0, 10)
        .map((id) => ({ m: movies[id], id })),
    [movies, ratings],
  )

  const genreStats = useMemo(() => {
    const counts = {}
    let noGenre = 0
    for (const m of Object.values(movies)) {
      const gs = m.genre_ids || []
      if (!gs.length) {
        noGenre++
        continue
      }
      for (const g of new Set(gs)) counts[g] = (counts[g] || 0) + 1
    }
    const arr = Object.entries(counts)
      .map(([g, c]) => ({ g: Number(g), c }))
      .sort((a, b) => b.c - a.c)
    return { arr, noGenre }
  }, [movies])

  const catCounts = useMemo(() => {
    const c = { good: 0, meh: 0, bad: 0 }
    for (const m of Object.values(movies)) c[m.category] = (c[m.category] || 0) + 1
    return c
  }, [movies])

  const duelCount = comparisons.filter((c) => c.winner !== 'none').length
  const maxGenre = genreStats.arr[0]?.c || 1

  return (
    <div>
      <div className="page-head">
        <h1>Profile</h1>
      </div>

      <div className="profile-card">
        <div className="profile-avatar">{(displayName[0] || '?').toUpperCase()}</div>
        <div className="profile-id">
          <div className="profile-name-row">
            <input
              className="search-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your username"
            />
            <button className="btn btn-primary btn-small" onClick={saveName}>
              {saved ? 'Saved ✓' : 'Save'}
            </button>
          </div>
          <span className="muted">
            {user ? user.email : 'Not signed in — username stored locally'}
          </span>
        </div>
      </div>

      <div className="stat-row">
        <span className="stat-chip">🎬 {Object.keys(movies).length} movies</span>
        <span className="stat-chip">⚔️ {duelCount} duels</span>
        {consistency.pct != null && (
          <span className="stat-chip">✓ {consistency.pct}% consistent</span>
        )}
        <span className="stat-chip cat-good">❤ {catCounts.good}</span>
        <span className="stat-chip cat-meh">😐 {catCounts.meh}</span>
        <span className="stat-chip cat-bad">👎 {catCounts.bad}</span>
      </div>

      <h2 className="profile-section">Top films</h2>
      {top.length === 0 ? (
        <p className="muted">No movies yet.</p>
      ) : (
        <ul className="movie-grid lb-grid">
          {top.map(({ m, id }, i) => {
            const src = posterUrl(m.poster_path, 'w185')
            return (
              <li key={id} className="movie-card lb-card">
                <div className="lb-poster-wrap">
                  {src ? (
                    <img className="poster" src={src} alt="" loading="lazy" />
                  ) : (
                    <div className="poster poster-fallback">🎬</div>
                  )}
                  <span className="lb-rank-badge">{i + 1}</span>
                  <span className="lb-score-badge">{Math.round(ratings[id])}</span>
                </div>
                <span className="movie-title" title={m.title}>
                  {m.title}
                </span>
                <span className="muted lb-meta-line">{m.year}</span>
              </li>
            )
          })}
        </ul>
      )}

      <h2 className="profile-section">Genres</h2>
      {genreStats.arr.length === 0 ? (
        <p className="muted">No genre info yet — add movies or load genres from the Leaderboard.</p>
      ) : (
        <div className="genre-stats">
          {genreStats.arr.slice(0, 10).map(({ g, c }) => (
            <div className="genre-row" key={g}>
              <span className="genre-name">{GENRES[g] || 'Other'}</span>
              <span className="genre-bar">
                <span
                  className="genre-bar-fill"
                  style={{ width: `${Math.round((c / maxGenre) * 100)}%` }}
                />
              </span>
              <span className="genre-count">{c}</span>
            </div>
          ))}
          {genreStats.noGenre > 0 && (
            <p className="muted">{genreStats.noGenre} films without genre info.</p>
          )}
        </div>
      )}
    </div>
  )
}