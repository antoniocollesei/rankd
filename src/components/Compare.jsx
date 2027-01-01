import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { computeRatings } from '../lib/bt'
import {
  pickBoundaryPair,
  pickComparisonPair,
  pickExploratoryPair,
  pickGroup,
} from '../lib/pairs'
import { buildGraph, pickInformativePair } from '../lib/graph'
import { posterUrl } from '../lib/tmdb'

const SORT_K = 5
const BRACKET_SIZE = 8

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
  const graph = useMemo(() => buildGraph(movies, ratings), [movies, ratings])

  const [mode, setMode] = useState('sort') // 'sort' | 'pair' | 'bracket'
  const [voted, setVoted] = useState(0)

  // ---- 1v1 selection (boundary / exploration / active-learning mix) ----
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
  const [pair, setPair] = useState(null)
  useEffect(() => {
    if (mode !== 'pair') return
    const valid = pair && movies[pair[0]] && movies[pair[1]]
    if (!valid) setPair(nextPair())
  }, [pair, mode, movies, ratings, comparisonCount, comparisons, graph])

  // ---- sort mode ----
  const [sortSet, setSortSet] = useState(null)
  const [ordered, setOrdered] = useState([])
  useEffect(() => {
    if (mode !== 'sort') return
    const valid =
      sortSet &&
      sortSet.length === SORT_K &&
      sortSet.every((id) => movies[id]) &&
      ordered.every((id) => sortSet.includes(id))
    if (!valid) {
      setSortSet(pickGroup(movies, ratings, comparisonCount, SORT_K))
      setOrdered([])
    }
  }, [mode, sortSet, ordered, movies, ratings, comparisonCount])

  function pickForSort(id) {
    if (ordered.includes(id)) return
    const next = [...ordered, id]
    if (next.length === SORT_K) {
      // emit every pairwise constraint of the ordering: C(K,2)
      for (let i = 0; i < next.length; i++)
        for (let j = i + 1; j < next.length; j++)
          dispatch({ type: 'ADD_COMPARISON', a: next[i], b: next[j], winner: 'a' })
      setVoted((v) => v + 1)
      setOrdered([])
      setSortSet(pickGroup(movies, ratings, comparisonCount, SORT_K))
    } else {
      setOrdered(next)
    }
  }

  // ---- bracket mode ----
  const newBracket = () => {
    const top = Object.keys(movies)
      .sort((a, b) => ratings[b] - ratings[a])
      .slice(0, BRACKET_SIZE)
    return { players: top, matchIndex: 0, winners: [], roundNo: 0, champion: null }
  }
  const [brk, setBrk] = useState(null)
  useEffect(() => {
    if (mode !== 'bracket') return
    if (!brk) {
      setBrk(newBracket())
      return
    }
    if (brk.champion) return
    const valid =
      brk.players.every((id) => movies[id]) && brk.matchIndex * 2 + 1 < brk.players.length
    if (!valid) setBrk(newBracket())
  }, [mode, brk, movies, ratings, comparisonCount])

  function bracketVote(winnerId) {
    if (!brk || brk.champion) return
    const a = brk.players[brk.matchIndex * 2]
    const b = brk.players[brk.matchIndex * 2 + 1]
    dispatch({
      type: 'ADD_COMPARISON',
      a,
      b,
      winner: winnerId === a ? 'a' : 'b',
    })
    setVoted((v) => v + 1)
    const winners = [...brk.winners, winnerId]
    const matchIndex = brk.matchIndex + 1
    const matchesPerRound = brk.players.length / 2
    if (matchIndex === matchesPerRound) {
      if (winners.length === 1) {
        setBrk({ ...brk, winners: [], matchIndex: 0, champion: winners[0] })
      } else {
        setBrk({
          players: winners,
          winners: [],
          matchIndex: 0,
          roundNo: brk.roundNo + 1,
          champion: null,
        })
      }
    } else {
      setBrk({ ...brk, winners, matchIndex })
    }
  }

  const movieCount = Object.keys(movies).length
  if (movieCount < 2) {
    return (
      <div className="empty-state">
        <h2>Not enough movies yet</h2>
        <p>
          Add at least two movies you have watched in <strong>My movies</strong>,
          then come back here to rank them.
        </p>
      </div>
    )
  }

  const sortRemaining = (sortSet || []).filter((id) => !ordered.includes(id))
  const bracketA = brk && !brk.champion ? brk.players[brk.matchIndex * 2] : null
  const bracketB = brk && !brk.champion ? brk.players[brk.matchIndex * 2 + 1] : null

  return (
    <div className="compare">
      <div className="mode-toggle">
        <button className={`chip ${mode === 'sort' ? 'chip-active' : ''}`} onClick={() => setMode('sort')}>
          Sort {SORT_K}
        </button>
        <button className={`chip ${mode === 'pair' ? 'chip-active' : ''}`} onClick={() => setMode('pair')}>
          1 vs 1
        </button>
        <button className={`chip ${mode === 'bracket' ? 'chip-active' : ''}`} onClick={() => setMode('bracket')}>
          Bracket
        </button>
      </div>

      {mode === 'sort' && (
        !sortSet ? (
          <div className="empty-state"><h2>Nothing to sort</h2><p>Add more movies.</p></div>
        ) : (
          <>
            <p className="compare-hint">
              Tap the films <strong>best → worst</strong> ({ordered.length}/{SORT_K})
            </p>
            {ordered.length > 0 && (
              <div className="sort-ordered">
                {ordered.map((id, i) => (
                  <span className="sort-chip" key={id}>
                    <b>{i + 1}</b> {movies[id].title}
                  </span>
                ))}
                <button className="btn btn-ghost btn-small" onClick={() => setOrdered((o) => o.slice(0, -1))}>
                  Undo
                </button>
              </div>
            )}
            <div className="sort-grid">
              {sortRemaining.map((id) => (
                <button className="duel-card group-card" key={id} onClick={() => pickForSort(id)}>
                  <Poster movie={movies[id]} big />
                  <span className="duel-title">{movies[id].title}</span>
                  {movies[id].year && <span className="duel-year">{movies[id].year}</span>}
                </button>
              ))}
            </div>
          </>
        )
      )}

      {mode === 'pair' && (
        !pair || !movies[pair[0]] || !movies[pair[1]] ? (
          <div className="empty-state"><h2>Nothing to compare</h2><p>Add more movies.</p></div>
        ) : (
          <>
            <p className="compare-hint">Which movie is better?</p>
            <div className="duel">
              <button className="duel-card" onClick={() => { dispatch({ type: 'ADD_COMPARISON', a: pair[0], b: pair[1], winner: 'a' }); setVoted((v) => v + 1); setPair(nextPair()) }}>
                <Poster movie={movies[pair[0]]} big />
                <span className="duel-title">{movies[pair[0]].title}</span>
                {movies[pair[0]].year && <span className="duel-year">{movies[pair[0]].year}</span>}
              </button>
              <span className="duel-vs">VS</span>
              <button className="duel-card" onClick={() => { dispatch({ type: 'ADD_COMPARISON', a: pair[0], b: pair[1], winner: 'b' }); setVoted((v) => v + 1); setPair(nextPair()) }}>
                <Poster movie={movies[pair[1]]} big />
                <span className="duel-title">{movies[pair[1]].title}</span>
                {movies[pair[1]].year && <span className="duel-year">{movies[pair[1]].year}</span>}
              </button>
            </div>
            <button className="btn btn-ghost dontknow" onClick={() => { dispatch({ type: 'ADD_COMPARISON', a: pair[0], b: pair[1], winner: 'none' }); setPair(nextPair()) }}>
              🤷 Don't know — skip this pair
            </button>
          </>
        )
      )}

      {mode === 'bracket' && (
        !brk || !bracketA || !bracketB ? (
          <div className="empty-state"><h2>Bracket over</h2><p>Start a new bracket to keep duelling.</p></div>
        ) : brk.champion ? (
          <div className="empty-state">
            <h2>🏆 Champion: {movies[brk.champion]?.title}</h2>
            <p>Winner of the {BRACKET_SIZE}-film bracket.</p>
            <button className="btn btn-primary" onClick={() => setBrk(newBracket())}>New bracket</button>
          </div>
        ) : (
          <>
            <p className="compare-hint">
              Bracket · round {brk.roundNo + 1} — which wins?
            </p>
            <div className="duel">
              <button className="duel-card" onClick={() => bracketVote(bracketA)}>
                <Poster movie={movies[bracketA]} big />
                <span className="duel-title">{movies[bracketA].title}</span>
                {movies[bracketA].year && <span className="duel-year">{movies[bracketA].year}</span>}
              </button>
              <span className="duel-vs">VS</span>
              <button className="duel-card" onClick={() => bracketVote(bracketB)}>
                <Poster movie={movies[bracketB]} big />
                <span className="duel-title">{movies[bracketB].title}</span>
                {movies[bracketB].year && <span className="duel-year">{movies[bracketB].year}</span>}
              </button>
            </div>
            {brk.winners.length > 0 && (
              <p className="compare-stats">
                Advancing: {brk.winners.map((id) => movies[id].title).join(', ')}
              </p>
            )}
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
        {mode === 'sort'
          ? `Ordering ${SORT_K} films records all ${ (SORT_K * (SORT_K - 1)) / 2 } pairwise results at once.`
          : mode === 'pair'
          ? 'Duels focus on similar, under-compared films and the top-100 boundary.'
          : `Single-elimination tournament of your top ${BRACKET_SIZE}: every match is a duel.`}
      </p>
    </div>
  )
}