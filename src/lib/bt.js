// Bradley-Terry ranking with category-based priors.
//
// Each movie starts with pseudo-results ("prior games") derived from its
// initial category, against a phantom average opponent (strength 1.0).
// Real head-to-head comparisons then update the strengths via the classic
// Zermelo / MM iteration:
//
//   beta_i <- W_i / sum_j n_ij / (beta_i + beta_j)
//
// Comparisons marked "don't know" carry no information and are ignored
// here (but still counted for stats elsewhere).

export const CATEGORIES = ['good', 'meh', 'bad']

export const CATEGORY_LABELS = {
  good: 'Loved it',
  meh: 'It was okay',
  bad: "Didn't like it",
}

// Prior pseudo-results per category (wins / losses vs the phantom average).
const PRIOR = {
  good: { wins: 4, losses: 0 },
  meh: { wins: 2, losses: 2 },
  bad: { wins: 0, losses: 4 },
}

const PHANTOM = 1.0 // phantom average opponent strength
const MIN_BETA = 0.01

/**
 * Compute Bradley-Terry strengths for all movies.
 * @param {Object} movies      map id -> { category, ... }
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
  const pairN = new Map() // "idA|idB" (sorted) -> count of real decisions

  for (const id of ids) {
    W[id] = 0
    realCount[id] = 0
    ratings[id] = 1.0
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

  // Add prior pseudo-results.
  for (const id of ids) {
    const p = PRIOR[movies[id].category] || PRIOR.meh
    W[id] += p.wins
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
      const p = PRIOR[movies[id].category] || PRIOR.meh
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