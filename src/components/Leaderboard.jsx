import { useMemo } from 'react'
import { useStore } from '../lib/store'
import {
  computeRatings,
  expectedScore,
  CATEGORY_LABELS,
  PROVISIONAL_THRESHOLD,
} from '../lib/bt'
import { posterUrl } from '../lib/tmdb'

export default function Leaderboard() {
  const { state } = useStore()
  const { movies, comparisons } = state

  const { ratings, comparisonCount } = useMemo(
    () => computeRatings(movies, comparisons),
    [movies, comparisons],
  )

  const ranked = useMemo(
    () =>
      Object.keys(movies)
        .sort((a, b) => ratings[b] - ratings[a])
        .map((id) => ({ movie: movies[id], id })),
    [movies, ratings],
  )

  if (ranked.length === 0) {
    return (
      <div className="empty-state">
        <h2>No ranking yet</h2>
        <p>Add movies to your library and start duelling — the leaderboard appears here.</p>
      </div>
    )
  }

  const maxBeta = Math.max(...ranked.map((r) => r.movie && ratings[r.id]))

  return (
    <div>
      <div className="page-head">
        <h1>Leaderboard</h1>
        <span className="muted">
          {ranked.length} movies ·{' '}
          {comparisons.filter((c) => c.winner !== 'none').length} decided duels
        </span>
      </div>
      <ol className="leaderboard">
        {ranked.map(({ movie, id }, index) => {
          const beta = ratings[id]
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
                    style={{ width: `${Math.round((beta / maxBeta) * 100)}%` }}
                  />
                </span>
              </span>
              <span className="lb-score" title="Expected win rate vs an average movie">
                {Math.round(expectedScore(beta) * 100)}%
              </span>
            </li>
          )
        })}
      </ol>
      <p className="compare-tip">
        Strengths use Bradley-Terry: your imported ratings seed an initial draft
        (the rating distribution is split into thirds), and every duel refines it
        chess-like. The percentage is the expected win rate against an average
        movie of your library.
      </p>
    </div>
  )
}