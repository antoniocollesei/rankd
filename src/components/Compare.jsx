import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { computeRatings, expectedScore, PROVISIONAL_THRESHOLD } from '../lib/bt'
import { pickComparisonPair } from '../lib/pairs'
import { posterUrl } from '../lib/tmdb'

function Poster({ movie, big }) {
  const src = posterUrl(movie.poster_path, big ? 'w342' : 'w185')
  return src ? (
    <img className={`poster ${big ? 'poster-big' : ''}`} src={src} alt={movie.title} loading="lazy" />
  ) : (
    <div className={`poster poster-fallback ${big ? 'poster-big' : ''}`}>🎬</div>
  )
}

export default function Compare() {
  const { state, dispatch } = useStore()
  const { movies, comparisons } = state

  const { ratings, comparisonCount } = useMemo(
    () => computeRatings(movies, comparisons),
    [movies, comparisons],
  )

  const [pair, setPair] = useState(null)
  const [voted, setVoted] = useState(0)

  // Keep a valid pair; draw a new one when needed.
  useEffect(() => {
    const valid =
      pair && movies[pair[0]] && movies[pair[1]]
    if (!valid) setPair(pickComparisonPair(movies, ratings, comparisonCount))
  }, [pair, movies, ratings, comparisonCount])

  if (Object.keys(movies).length < 2) {
    return (
      <div className="empty-state">
        <h2>Not enough movies yet</h2>
        <p>
          Add at least two movies you have watched in <strong>My movies</strong>,
          then come back here to rank them with head-to-head duels.
        </p>
      </div>
    )
  }

  if (!pair) {
    return (
      <div className="empty-state">
        <h2>Nothing to compare</h2>
        <p>Add more movies to your library.</p>
      </div>
    )
  }

  const [idA, idB] = pair
  const movieA = movies[idA]
  const movieB = movies[idB]

  function vote(winner) {
    dispatch({ type: 'ADD_COMPARISON', a: idA, b: idB, winner })
    setVoted((v) => v + 1)
    setPair(pickComparisonPair(movies, ratings, comparisonCount))
  }

  return (
    <div className="compare">
      <p className="compare-hint">Which movie is better?</p>
      <div className="duel">
        <button className="duel-card" onClick={() => vote('a')}>
          <Poster movie={movieA} big />
          <span className="duel-title">{movieA.title}</span>
          {movieA.year && <span className="duel-year">{movieA.year}</span>}
        </button>
        <span className="duel-vs">VS</span>
        <button className="duel-card" onClick={() => vote('b')}>
          <Poster movie={movieB} big />
          <span className="duel-title">{movieB.title}</span>
          {movieB.year && <span className="duel-year">{movieB.year}</span>}
        </button>
      </div>
      <button className="btn btn-ghost dontknow" onClick={() => vote('none')}>
        🤷 Don't know — skip this pair
      </button>
      {voted > 0 && (
        <p className="compare-stats">
          {comparisons.filter((c) => c.winner !== 'none').length} duels decided ·{' '}
          {comparisons.filter((c) => c.winner === 'none').length} skipped
        </p>
      )}
      <p className="compare-tip">
        Tip: duels focus on movies with similar standing and few comparisons, so
        your ranking grows fast. Check the <strong>Leaderboard</strong> to see it
        take shape.
      </p>
    </div>
  )
}