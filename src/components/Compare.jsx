import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { computeRatings } from '../lib/bt'
import { pickBoundaryPair, pickComparisonPair, pickExploratoryPair, pickGroup } from '../lib/pairs'
import { buildGraph, pickInformativePair } from '../lib/graph'
import { posterUrl } from '../lib/tmdb'

function Poster({ movie, big }) {
  const src = posterUrl(movie.poster_path, big ? 'w342' : 'w185')
  return src ? (
    <img className={`poster ${big ? 'poster-big' : ''}`} src={src} alt={movie.title} loading="lazy" />
  ) : (
    <div className={`poster poster-fallback ${big ? 'poster-big' : ''}`}>🎬</div>
  )
}

const GROUP_SIZE = 4

export default function Compare() {
  const { state, dispatch } = useStore()
  const { movies, comparisons } = state

  const { ratings, comparisonCount } = useMemo(
    () => computeRatings(movies, comparisons),
    [movies, comparisons],
  )
  const graph = useMemo(() => buildGraph(movies, ratings), [movies, ratings])

  const [mode, setMode] = useState('group') // 'group' | 'pair'
  const [voted, setVoted] = useState(0)

  // --- 1v1 state ---
  const [pair, setPair] = useState(null)
  // Duel selection mix: ~25% boundary (resolve the top-100 cut), ~15%
  // exploration (least-compared), rest active-learning (close-in-graph).
  const nextPair = () => {
    const r = Math.random()
    const picked =
      r < 0.25
        ? pickBoundaryPair(movies, ratings)
        : r < 0.4
        ? pickExploratoryPair(movies, ratings, comparisonCount)
        : pickInformativePair(movies, ratings, comparisonCount, comparisons, graph)
    return picked || pickComparisonPair(movies, ratings, comparisonCount)
  }
  useEffect(() => {
    if (mode !== 'pair') return
    const valid = pair && movies[pair[0]] && movies[pair[1]]
    if (!valid) setPair(nextPair())
  }, [pair, mode, movies, ratings, comparisonCount, comparisons, graph])

  // --- group state ---
  const [group, setGroup] = useState(null)
  const [phase, setPhase] = useState('best') // 'best' | 'worst'
  const [best, setBest] = useState(null)
  useEffect(() => {
    if (mode !== 'group') return
    const valid = group && group.length === GROUP_SIZE && group.every((id) => movies[id])
    if (!valid) {
      setGroup(pickGroup(movies, ratings, comparisonCount, GROUP_SIZE))
      setPhase('best')
      setBest(null)
    }
  }, [group, mode, movies, ratings, comparisonCount])

  const movieCount = Object.keys(movies).length
  if (movieCount < 2) {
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

  function vote(winner) {
    dispatch({ type: 'ADD_COMPARISON', a: pair[0], b: pair[1], winner })
    setVoted((v) => v + 1)
    setPair(nextPair())
  }

  function onGroupClick(id) {
    if (phase === 'best') {
      setBest(id)
      setPhase('worst')
      return
    }
    if (id === best) return
    // best beats every other in the group
    for (const o of group) {
      if (o !== best) dispatch({ type: 'ADD_COMPARISON', a: best, b: o, winner: 'a' })
    }
    // worst loses to everyone except best (already recorded)
    for (const o of group) {
      if (o !== best && o !== id) dispatch({ type: 'ADD_COMPARISON', a: o, b: id, winner: 'a' })
    }
    setVoted((v) => v + 1)
    setBest(null)
    setPhase('best')
    setGroup(pickGroup(movies, ratings, comparisonCount, GROUP_SIZE))
  }

  function skipGroup() {
    setVoted((v) => v + 1)
    setBest(null)
    setPhase('best')
    setGroup(pickGroup(movies, ratings, comparisonCount, GROUP_SIZE))
  }

  return (
    <div className="compare">
      <div className="mode-toggle">
        <button
          className={`chip ${mode === 'group' ? 'chip-active' : ''}`}
          onClick={() => setMode('group')}
        >
          Group of {GROUP_SIZE}
        </button>
        <button
          className={`chip ${mode === 'pair' ? 'chip-active' : ''}`}
          onClick={() => setMode('pair')}
        >
          1 vs 1
        </button>
      </div>

      {mode === 'group' ? (
        !group ? (
          <div className="empty-state">
            <h2>Nothing to compare</h2>
            <p>Add more movies to your library.</p>
          </div>
        ) : (
          <>
            <p className="compare-hint">
              {phase === 'best'
                ? `Pick the BEST of these ${GROUP_SIZE}`
                : `Now pick the WORST of the rest`}
            </p>
            <div className="duel-grid">
              {group.map((id) => {
                const m = movies[id]
                const isBest = id === best
                return (
                  <button
                    key={id}
                    className={`duel-card group-card ${isBest ? 'picked-best' : ''}`}
                    onClick={() => onGroupClick(id)}
                    disabled={phase === 'worst' && isBest}
                  >
                    <Poster movie={m} big />
                    <span className="duel-title">{m.title}</span>
                    {m.year && <span className="duel-year">{m.year}</span>}
                  </button>
                )
              })}
            </div>
            <button className="btn btn-ghost dontknow" onClick={skipGroup}>
              🤷 Skip this group
            </button>
          </>
        )
      ) : (
        !pair || !movies[pair[0]] || !movies[pair[1]] ? (
          <div className="empty-state">
            <h2>Nothing to compare</h2>
            <p>Add more movies to your library.</p>
          </div>
        ) : (
          <>
            <p className="compare-hint">Which movie is better?</p>
            <div className="duel">
              <button className="duel-card" onClick={() => vote('a')}>
                <Poster movie={movies[pair[0]]} big />
                <span className="duel-title">{movies[pair[0]].title}</span>
                {movies[pair[0]].year && (
                  <span className="duel-year">{movies[pair[0]].year}</span>
                )}
              </button>
              <span className="duel-vs">VS</span>
              <button className="duel-card" onClick={() => vote('b')}>
                <Poster movie={movies[pair[1]]} big />
                <span className="duel-title">{movies[pair[1]].title}</span>
                {movies[pair[1]].year && (
                  <span className="duel-year">{movies[pair[1]].year}</span>
                )}
              </button>
            </div>
            <button className="btn btn-ghost dontknow" onClick={() => vote('none')}>
              🤷 Don't know — skip this pair
            </button>
          </>
        )
      )}

      {voted > 0 && (
        <p className="compare-stats">
          {comparisons.filter((c) => c.winner !== 'none').length} duels decided ·{' '}
          {comparisons.filter((c) => c.winner === 'none').length} skipped
        </p>
      )}
      <p className="compare-tip">
        {mode === 'group'
          ? 'Group mode extracts several comparisons per click: the best wins against everyone, the worst loses to everyone — so four films move per interaction.'
          : 'Duels focus on movies with similar standing and few comparisons, so your ranking grows fast.'}
      </p>
    </div>
  )
}