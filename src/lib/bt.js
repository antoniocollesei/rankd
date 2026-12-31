// Bradley-Terry ranking with continuous rating-based priors.
//
// Every movie is seeded with a "prior" score in [0, 1] that encodes how the
// owner originally rated it. That prior is turned into pseudo-results ("prior
// games") against a phantom average opponent (strength 1.0), producing an
// initial draft leaderboard purely from the ratings. Real head-to-head duels
// then update the strengths via the classic Zermelo / MM iteration:
//
//   beta_i <- W_i / sum_j n_ij / (beta_i + beta_j)
//
// So the draft starts from the rating distribution and the battles refine it
// in a chess-like (Elo/Bradley-Terry) manner. Comparisons marked "don't know"
// carry no information and are ignored here (but still counted for stats).

export const CATEGORIES = ['good', 'meh', 'bad']

export const CATEGORY_LABELS = {
  good: 'Loved it',
  meh: 'It was okay',
  bad: "Didn't like it",
}

// Number of virtual games the prior is worth. Higher = the initial rating has
// more weight; lower = duels override the prior faster.
const PRIOR_GAMES = 4

// Fallback pseudo-results used only when a movie has no numeric `prior`
// (e.g. manually added without a rating). Keyed by category.
const PRIOR = {
  good: { wins: 4, losses: 0 },
  meh: { wins: 2, losses: 2 },
  bad: { wins: 0, losses: 4 },
}

const PHANTOM = 1.0 // phantom average opponent strength
const MIN_BETA = 0.01

/**
 * Resolve the pseudo-results a movie contributes from its initial rating.
 * Prefers the continuous `prior` (0..1); falls back to category priors.
 * @param {Object} movie { category, prior? }
 * @returns {{ wins: number, losses: number }}
 */
export function priorGames(movie) {
  const p = movie && movie.prior
  if (typeof p === 'number' && p >= 0 && p <= 1) {
    const wins = Math.round(PRIOR_GAMES * p)
    return { wins, losses: PRIOR_GAMES - wins }
  }
  return PRIOR[movie && movie.category] || PRIOR.meh
}

/**
 * Compute Bradley-Terry strengths for all movies.
 * @param {Object} movies      map id -> { category, prior?, ... }
 * @param {Array}  comparisons list of { a, b, winner: 'a'|'b'|'none' }
 * @returns {{ ratings: Object<string, number>, comparisonCount: Object<string, number> }}
 */
export function computeRatings(movies, comparisons, iterations = 300) {
  const ids = Object.keys(movies)
  /** @type {Object<string, number>} */
  const ratings = {}
  /** @type {Object<string, number>} */
  const comparisonCount = {}
  if (ids.length === 0) return { ratings, comparisonCount }

  const W = Object.create(null) // wins (real + prior)
  const realCount = Object.create(null) // real comparisons only
  const priorWL = Object.create(null) // prior wins/losses per movie
  const pairN = new Map() // "idA|idB" (sorted) -> count of real decisions

  for (const id of ids) {
    W[id] = 0
    realCount[id] = 0
    ratings[id] = 1.0
    priorWL[id] = priorGames(movies[id])
  }

  for (const c of comparisons) {
    const { a, b } = c
    if (W[a] === undefined || W[b] === undefined) continue
    realCount[a]++
    realCount[b]++
    if (c.winner === 'none') continue // "don't know": no information
    const [winner, loser] = c.winner === 'a' ? [a, b] : [b, a]
    W[winner] += 1
    const key = a < b ? `${a}|${b}` : `${b}|${a}`
    pairN.set(key, (pairN.get(key) || 0) + 1)
  }

  // Add prior pseudo-results (the rating-based draft).
  for (const id of ids) {
    W[id] += priorWL[id].wins
  }

  // Zermelo (MM) iterations, using the previous strengths each sweep.
  for (let it = 0; it < iterations; it++) {
    const next = Object.create(null)
    let delta = 0

    // Pre-compute, per movie, the sum over real opponents.
    const realDenom = Object.create(null)
    for (const id of ids) realDenom[id] = 0
    for (const [key, n] of pairN) {
      const [x, y] = key.split('|')
      const term = n / (ratings[x] + ratings[y])
      realDenom[x] += term
      realDenom[y] += term
    }

    for (const id of ids) {
      const p = priorWL[id]
      // Prior losses count as games vs the phantom opponent.
      const denom = realDenom[id] + p.losses / (ratings[id] + PHANTOM)
      next[id] = Math.max(W[id] / denom, MIN_BETA)
      delta = Math.max(delta, Math.abs(next[id] - ratings[id]))
    }

    for (const id of ids) ratings[id] = next[id]
    if (delta < 1e-10) break
  }

  // Normalize so the geometric mean is 1.0 ("average movie of your library").
  let logSum = 0
  for (const id of ids) logSum += Math.log(ratings[id])
  const geo = Math.exp(logSum / ids.length)
  for (const id of ids) ratings[id] /= geo

  for (const id of ids) comparisonCount[id] = realCount[id]
  return { ratings, comparisonCount }
}

/** Expected win probability of `beta` against a phantom average movie. */
export function expectedScore(beta) {
  return beta / (beta + PHANTOM)
}

/** A movie is "provisional" until it has taken part in enough real duels. */
export const PROVISIONAL_THRESHOLD = 5