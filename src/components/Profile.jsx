import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { useAuth } from '../lib/auth'
import { computeRatings } from '../lib/bt'
import { GENRES, posterUrl } from '../lib/tmdb'
import { rankingConsistency } from '../lib/evaluate'
import {
  saveUsername,
  getFollowCounts,
  getSocialLists,
  isFollowing,
  setFollow,
  getProfile,
} from '../lib/social'

export default function Profile({ userId, onClose }) {
  const { state } = useStore()
  const { user, updateUsername } = useAuth()
  const { movies, comparisons } = state

  const me = user?.id
  const target = userId || me
  const isSelf = !userId || userId === me

  // --- username editing (self) ---
  const [name, setName] = useState('')
  const [saved, setSaved] = useState(false)
  const [nameError, setNameError] = useState(null)

  // --- social state ---
  const [soc, setSoc] = useState({
    username: null,
    counts: { followers: 0, following: 0 },
    following: [],
    followers: [],
    iFollow: false,
  })
  const [busy, setBusy] = useState(false)

  async function loadSocial() {
    if (!target) return
    const [counts, lists, follow, prof] = await Promise.all([
      getFollowCounts(target),
      getSocialLists(target),
      isFollowing(me, target),
      getProfile(target),
    ])
    setSoc({
      username: prof?.username || null,
      counts,
      following: lists.following,
      followers: lists.followers,
      iFollow: follow,
    })
  }

  useEffect(() => {
    loadSocial()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, me])

  useEffect(() => {
    if (isSelf) {
      setName(
        user?.user_metadata?.username ||
          localStorage.getItem('rankd.username') ||
          soc.username ||
          '',
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSelf, user, soc.username])

  const displayName = isSelf
    ? user?.user_metadata?.username ||
      localStorage.getItem('rankd.username') ||
      soc.username ||
      user?.email ||
      'You'
    : soc.username || 'user'

  async function saveName() {
    const v = name.trim()
    if (!v || !me) return
    const res = await saveUsername(me, v)
    if (!res.ok) {
      setNameError(res.reason === 'taken' ? 'Username already taken.' : res.reason)
      return
    }
    setNameError(null)
    localStorage.setItem('rankd.username', v)
    if (user) updateUsername(v)
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
    loadSocial()
  }

  async function toggleFollow() {
    if (!me || busy) return
    setBusy(true)
    await setFollow(me, target, !soc.iFollow)
    await loadSocial()
    setBusy(false)
  }

  // --- self stats ---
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

  const socialChips = (
    <div className="stat-row">
      <span className="stat-chip">👥 {soc.counts.following} following</span>
      <span className="stat-chip">🔔 {soc.counts.followers} followers</span>
    </div>
  )

  const socialLists =
    soc.following.length || soc.followers.length ? (
      <div className="social-lists">
        {soc.following.length > 0 && (
          <div>
            <span className="movie-cast-label">Following</span>
            <div className="movie-cast-list">
              {soc.following.map((n) => (
                <span className="cast-chip" key={`f${n}`}>{n}</span>
              ))}
            </div>
          </div>
        )}
        {soc.followers.length > 0 && (
          <div>
            <span className="movie-cast-label">Followers</span>
            <div className="movie-cast-list">
              {soc.followers.map((n) => (
                <span className="cast-chip" key={`r${n}`}>{n}</span>
              ))}
            </div>
          </div>
        )}
      </div>
    ) : null

  const body = (
    <div>
      {!isSelf && onClose && (
        <div className="overlay-head">
          <h2>Profile</h2>
          <button className="btn btn-ghost" onClick={onClose}>✕</button>
        </div>
      )}

      <div className="profile-card">
        <div className="profile-avatar">{(displayName[0] || '?').toUpperCase()}</div>
        <div className="profile-id">
          {isSelf ? (
            <>
              <div className="profile-name-row">
                <input
                  className="search-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your username (unique)"
                />
                <button className="btn btn-primary btn-small" onClick={saveName}>
                  {saved ? 'Saved ✓' : 'Save'}
                </button>
              </div>
              {nameError && <p className="error-box">{nameError}</p>}
              <span className="muted">
                {user ? user.email : 'Not signed in — username stored locally'}
              </span>
            </>
          ) : (
            <>
              <h2 style={{ marginBottom: 4 }}>{displayName}</h2>
              {user ? (
                <button
                  className={`btn btn-small ${soc.iFollow ? '' : 'btn-primary'}`}
                  onClick={toggleFollow}
                  disabled={busy}
                >
                  {soc.iFollow ? 'Unfollow' : 'Follow'}
                </button>
              ) : (
                <span className="muted">Sign in to follow.</span>
              )}
            </>
          )}
        </div>
      </div>

      {socialChips}
      {socialLists}

      {isSelf && (
        <>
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
                    <span className="movie-title" title={m.title}>{m.title}</span>
                    <span className="muted lb-meta-line">{m.year}</span>
                  </li>
                )
              })}
            </ul>
          )}

          <h2 className="profile-section">Genres</h2>
          {genreStats.arr.length === 0 ? (
            <p className="muted">No genre info yet.</p>
          ) : (
            <div className="genre-stats">
              {genreStats.arr.slice(0, 10).map(({ g, c }) => (
                <div className="genre-row" key={g}>
                  <span className="genre-name">{GENRES[g] || 'Other'}</span>
                  <span className="genre-bar">
                    <span className="genre-bar-fill" style={{ width: `${Math.round((c / maxGenre) * 100)}%` }} />
                  </span>
                  <span className="genre-count">{c}</span>
                </div>
              ))}
              {genreStats.noGenre > 0 && (
                <p className="muted">{genreStats.noGenre} films without genre info.</p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )

  if (onClose) {
    return (
      <div className="overlay" onClick={onClose}>
        <div className="overlay-panel" onClick={(e) => e.stopPropagation()}>
          {body}
        </div>
      </div>
    )
  }
  return <div>{body}</div>
}