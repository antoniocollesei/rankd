import { useMemo } from 'react'
import { useStore } from '../lib/store'
import {
  computeRatings,
  CATEGORY_LABELS,
  PROVISIONAL_THRESHOLD,
} from '../lib/bt'
import { buildGraph, smoothRatings } from '../lib/graph'
import { rankingConsistency } from '../lib/evaluate'
import { posterUrl } from '../lib/tmdb'

export default function Leaderboard() {
  const { state } = useStore()
  const { movies, comparisons } = state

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
        // Sort by (smoothed) score desc; tie-break by the imported rating prior.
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

  const maxScore = Math.max(...ranked.map((r) => scores[r.id]))

  return (
    <div>
      <div className="page-head">
        <h1>Leaderboard</h1>
        <span className="muted">
          {ranked.length} movies ·{' '}
          {comparisons.filter((c) => c.winner !== 'none').length} decided duels
          {consistency.pct != null && (
            <>
              {' · '}
              <span
                className="badge"
                title="Share of decided duels your current order agrees with (higher = more consistent)"
              >
                ✓ {consistency.pct}% consistent
              </span>
            </>
          )}
        </span>
      </div>
      <ol className="leaderboard">
        {ranked.map(({ movie, id }, index) => {
          const score = scores[id]
          const count = comparisonCount[id] || 0
          const provisional = count < PROVISIONAL_THRESHOLD
          const src = posterUrl(movie.poster_path, 'w92')
          return (
            <li key={id} className="lb-row">
              <span className="lb-rank">{index + 1}</span>
              {src ? (
                <img className="lb-poster" src={src} alt="" loading="lazy" />
              ) : (
                <span className="lb-poster lb-fallback">🎬</span>
              )}
              <span className="lb-info">
                <span className="lb-title">
                  {movie.title}{' '}
                  {movie.year && <span className="muted">({movie.year})</span>}
                </span>
                <span className="lb-meta">
                  <span className={`cat-dot cat-${movie.category}`} title={CATEGORY_LABELS[movie.category]} />
                  {count} duel{count === 1 ? '' : 's'}
                  {provisional && <em className="provisional"> · provisional</em>}
                </span>
                <span className="lb-bar">
                  <span
                    className="lb-bar-fill"
                    style={{ width: `${Math.round((score / maxScore) * 100)}%` }}
                  />
                </span>
              </span>
              <span className="lb-score" title="Elo rating">
                {Math.round(score)}
              </span>
            </li>
          )
        })}
      </ol>
      <p className="compare-tip">
        Classic Elo (chess-style): movies start at 1500 / 1000 / 500 depending on
        their category, and every duel moves points between them — beating a
        stronger film wins more points than beating a weaker one, scaled by the
        rating gap.
      </p>
    </div>
  )
}