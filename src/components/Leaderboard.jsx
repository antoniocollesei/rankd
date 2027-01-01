import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import {
  computeRatings,
  CATEGORY_LABELS,
  PROVISIONAL_THRESHOLD,
} from '../lib/bt'
import { buildGraph, smoothRatings } from '../lib/graph'
import { rankingConsistency } from '../lib/evaluate'
import { posterUrl, movieDetails, GENRES } from '../lib/tmdb'

const TOP_N = 100

export default function Leaderboard() {
  const { state, dispatch } = useStore()
  const { movies, comparisons } = state
  const [showAll, setShowAll] = useState(false)
  const [genre, setGenre] = useState('all')
  const [enriching, setEnriching] = useState(false)
  const [enrichDone, setEnrichDone] = useState(0)

  const { ratings, comparisonCount } = useMemo(
    () => computeRatings(movies, comparisons),
    [movies, comparisons],
  )
  const graph = useMemo(() => buildGraph(movies, ratings), [movies, ratings])
  // Bounded graph smoothing refines provisional (low-comparison) scores.
  const scores = useMemo(
    () => smoothRatings(movies, ratings, comparisonCount, graph),
    [movies, ratings, comparisonCount, graph],
  )

  const ranked = useMemo(
    () =>
      Object.keys(movies)
        .sort(
          (a, b) =>
            scores[b] - scores[a] ||
            (movies[b].prior ?? 0.5) - (movies[a].prior ?? 0.5),
        )
        .map((id) => ({ movie: movies[id], id })),
    [movies, scores],
  )

  // Trust signal: how much the current order agrees with your duels.
  const consistency = useMemo(
    () => rankingConsistency(comparisons, scores),
    [comparisons, scores],
  )

  if (ranked.length === 0) {
    return (
      <div className="empty-state">
        <h2>No ranking yet</h2>
        <p>Add movies to your library and start duelling — the leaderboard appears here.</p>
      </div>
    )
  }

  const missingGenre = Object.values(movies).filter((m) => !m.genre_ids).length

  const filteredRanked =
    genre === 'all'
      ? ranked
      : ranked.filter((r) => (r.movie.genre_ids || []).includes(Number(genre)))

  const displayed = showAll ? filteredRanked : filteredRanked.slice(0, TOP_N)

  // On-demand backfill of genre info for older library entries.
  async function backfillGenres() {
    if (enriching) return
    const missing = Object.values(movies).filter((m) => !m.genre_ids)
    if (!missing.length) return
    setEnriching(true)
    setEnrichDone(0)
    const BATCH = 10
    for (let i = 0; i < missing.length; i += BATCH) {
      const chunk = missing.slice(i, i + BATCH)
      const pairs = await Promise.all(
        chunk.map(async (m) => {
          try {
            const d = await movieDetails(m.id)
            return [m.id, d.genre_ids || (d.genres || []).map((g) => g.id) || []]
          } catch {
            return [m.id, []]
          }
        }),
      )
      const genres = Object.fromEntries(pairs.filter(([, g]) => g && g.length))
      if (Object.keys(genres).length) dispatch({ type: 'ENRICH_GENRES', genres })
      setEnrichDone(Math.min(i + BATCH, missing.length))
    }
    setEnriching(false)
  }

  return (
    <div>
      <div className="page-head">
        <h1>Leaderboard</h1>
        <div className="action-group">
          {consistency.pct != null && (
            <span
              className="badge"
              title="Share of decided duels your current order agrees with (higher = more consistent)"
            >
              ✓ {consistency.pct}% consistent
            </span>
          )}
          <select
            className="cat-select"
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            title="Show the top-N of a genre"
          >
            <option value="all">All genres</option>
            {Object.entries(GENRES).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <button
            className="btn btn-ghost btn-small"
            onClick={() => setShowAll((s) => !s)}
          >
            {showAll ? `Show top ${TOP_N}` : `Show all (${filteredRanked.length})`}
          </button>
        </div>
      </div>
      <p className="compare-tip">
        {genre === 'all'
          ? `Showing the top ${Math.min(TOP_N, filteredRanked.length)} of ${filteredRanked.length}.`
          : `Top ${Math.min(TOP_N, filteredRanked.length)} of ${filteredRanked.length} in ${GENRES[genre]}.`}
      </p>
      {genre !== 'all' && missingGenre > 0 && !enriching && (
        <p className="compare-tip">
          {missingGenre} films still lack genre info.{' '}
          <button className="btn btn-ghost btn-small" onClick={backfillGenres}>
            Load genres
          </button>
        </p>
      )}
      {enriching && (
        <p className="compare-tip">Loading genres… {enrichDone}/{missingGenre}</p>
      )}

      <ul className="movie-grid lb-grid">
        {displayed.map(({ movie, id }, index) => {
          const score = scores[id]
          const count = comparisonCount[id] || 0
          const provisional = count < PROVISIONAL_THRESHOLD
          const src = posterUrl(movie.poster_path, 'w185')
          return (
            <li key={id} className="movie-card lb-card">
              <div className="lb-poster-wrap">
                {src ? (
                  <img className="poster" src={src} alt={movie.title} loading="lazy" />
                ) : (
                  <div className="poster poster-fallback">🎬</div>
                )}
                <span className="lb-rank-badge">{index + 1}</span>
                <span className="lb-score-badge" title="Elo score">
                  {Math.round(score)}
                </span>
              </div>
              <span className="movie-title" title={movie.title}>
                {movie.title}
              </span>
              <span className="muted lb-meta-line">
                {movie.year} · {count} duel{count === 1 ? '' : 's'}
                {provisional && ' · prov.'}
              </span>
              <span className="lb-catline">
                <span className={`cat-dot cat-${movie.category}`} />
                {CATEGORY_LABELS[movie.category]}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}