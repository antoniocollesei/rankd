// Chooses the next head-to-head pair.
//
// Strategy (from the agreed design):
//  - Movies with fewer comparisons are picked more often (cold-start boost).
//  - 70% of duels stay inside the same initial category (the categories are
//    a prior: same-category duels are the most informative for ordering),
//    30% cross categories to validate the prior.
//  - Within that, prefer movies with a close Elo rating, picking randomly
//    among the 3 closest to keep things unpredictable.

/**
 * @returns {[string, string] | null} pair of movie ids, or null if impossible
 */
export function pickComparisonPair(movies, ratings, comparisonCount, rng = Math.random) {
  const ids = Object.keys(movies)
  if (ids.length < 2) return null

  // Weight toward less-compared movies.
  const weights = ids.map((id) => 1 + 1 / (1 + (comparisonCount[id] || 0)))
  const total = weights.reduce((s, w) => s + w, 0)
  let r = rng() * total
  let first = ids[ids.length - 1]
  for (let i = 0; i < ids.length; i++) {
    r -= weights[i]
    if (r <= 0) {
      first = ids[i]
      break
    }
  }

  const sameCategory = rng() < 0.7
  let candidates = ids.filter(
    (id) =>
      id !== first &&
      (!sameCategory || movies[id].category === movies[first].category),
  )
  if (candidates.length === 0) {
    candidates = ids.filter((id) => id !== first)
  }
  if (candidates.length === 0) return null

  candidates.sort(
    (x, y) =>
      Math.abs(ratings[x] - ratings[first]) -
      Math.abs(ratings[y] - ratings[first]),
  )
  const top = candidates.slice(0, Math.min(3, candidates.length))
  const second = top[Math.floor(rng() * top.length)]
  return [first, second]
}

/**
 * Boundary bias: duel two films straddling the top-K cut (the most uncertain
 * region), to resolve who is in / out of the top set.
 * @returns {[string,string] | null}
 */
export function pickBoundaryPair(movies, ratings, k = 100, rng = Math.random) {
  const ids = Object.keys(movies)
  if (ids.length < 4) return null
  const sorted = [...ids].sort((a, b) => ratings[b] - ratings[a])
  const lo = Math.max(0, k - 20)
  const hi = Math.min(sorted.length - 1, k + 19)
  const zone = sorted.slice(lo, hi + 1)
  if (zone.length < 2) return null
  const i = Math.floor(rng() * zone.length)
  let j = Math.floor(rng() * (zone.length - 1))
  if (j >= i) j++
  return [zone[i], zone[j]]
}

/**
 * Exploration quota: pick the least-compared movie and duel it against its
 * closest neighbour, so under-exposed films still enter the ranking.
 * @returns {[string,string] | null}
 */
export function pickExploratoryPair(movies, ratings, comparisonCount) {
  const ids = Object.keys(movies)
  if (ids.length < 2) return null
  let seed = ids[0]
  for (const id of ids) {
    if ((comparisonCount[id] || 0) < (comparisonCount[seed] || 0)) seed = id
  }
  const opp = ids
    .filter((i) => i !== seed)
    .sort(
      (x, y) =>
        Math.abs(ratings[x] - ratings[seed]) -
        Math.abs(ratings[y] - ratings[seed]),
    )[0]
  return opp ? [seed, opp] : null
}

/**
 * Chooses a group of `n` movies to compare together (best/worst of n).
 * Picks a seed (weighted toward less-compared) then the n-1 closest by Elo,
 * so the group is tight and each pick is maximally informative.
 * @returns {string[] | null} array of n movie ids, or null if impossible
 */
export function pickGroup(movies, ratings, comparisonCount, n = 4, rng = Math.random) {
  const ids = Object.keys(movies)
  if (ids.length < n) return null

  const weights = ids.map((id) => 1 + 1 / (1 + (comparisonCount[id] || 0)))
  const total = weights.reduce((s, w) => s + w, 0)
  let r = rng() * total
  let first = ids[ids.length - 1]
  for (let i = 0; i < ids.length; i++) {
    r -= weights[i]
    if (r <= 0) {
      first = ids[i]
      break
    }
  }

  const others = ids
    .filter((id) => id !== first)
    .sort(
      (x, y) =>
        Math.abs(ratings[x] - ratings[first]) -
        Math.abs(ratings[y] - ratings[first]),
    )
  // Take a few of the closest, then shuffle slightly for variety.
  const pool = others.slice(0, Math.min(others.length, (n - 1) + 3))
  const chosen = []
  while (chosen.length < n - 1 && pool.length) {
    const i = Math.floor(rng() * pool.length)
    chosen.push(pool[i])
    pool.splice(i, 1)
  }
  return [first, ...chosen]
}