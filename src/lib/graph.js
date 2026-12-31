// Graph layer over the movie library.
//
//  - buildGraph: a sparse kNN similarity graph (nearest neighbours in Elo),
//    built in O(N·k) by walking the rating-sorted list.
//  - smoothRatings: bounded graph smoothing used as a *regularizer* for
//    provisional (low-comparison) nodes only, so duels constraints on
//    well-compared films are never broken.
//  - pickInformativePair: active-learning duel selection — prefer pairs that
//    are close in the graph but have few direct comparisons (max information).

const K = 6 // neighbours on each side in the rating-sorted list

/**
 * Build a kNN similarity graph over Elo ratings.
 * @returns {Map<string, Array<{id:string, w:number}>>}
 */
export function buildGraph(movies, ratings, k = K) {
  const ids = Object.keys(movies)
  /** @type {Map<string, Array<{id:string,w:number}>>} */
  const adj = new Map()
  for (const id of ids) adj.set(id, [])
  if (ids.length < 2) return adj

  const sorted = [...ids].sort((a, b) => ratings[b] - ratings[a])
  for (let i = 0; i < sorted.length; i++) {
    const lo = Math.max(0, i - k)
    const hi = Math.min(sorted.length - 1, i + k)
    for (let j = lo; j <= hi; j++) {
      if (j === i) continue
      const a = sorted[i]
      const b = sorted[j]
      const d = Math.abs(ratings[a] - ratings[b])
      const w = 1 / (1 + d / 100) // closeness weight
      adj.get(a).push({ id: b, w })
      adj.get(b).push({ id: a, w })
    }
  }
  return adj
}

/**
 * Bounded graph smoothing (regularizer). Only nodes with fewer than
 * `threshold` comparisons are nudged toward their neighbours' average,
 * clamped to ±maxStep, so head-to-head constraints stay intact.
 */
export function smoothRatings(movies, ratings, comparisonCount, graph, opts = {}) {
  const { threshold = 5, lambda = 0.35, maxStep = 60 } = opts
  const out = { ...ratings }
  for (const id of Object.keys(movies)) {
    const cnt = comparisonCount[id] || 0
    if (cnt >= threshold) continue // well-compared: keep pure Elo
    const neigh = graph.get(id) || []
    if (!neigh.length) continue
    let wsum = 0
    let val = 0
    for (const { id: nid, w } of neigh) {
      wsum += w
      val += w * ratings[nid]
    }
    const avg = val / wsum
    const delta = lambda * (avg - ratings[id])
    out[id] = ratings[id] + Math.max(-maxStep, Math.min(maxStep, delta))
  }
  return out
}

/**
 * Active-learning pair selection: pick an under-compared seed, then a graph
 * neighbour with the fewest direct comparisons (most informative duel).
 * @returns {[string,string] | null}
 */
export function pickInformativePair(
  movies,
  ratings,
  comparisonCount,
  comparisons,
  graph,
  rng = Math.random,
) {
  const ids = Object.keys(movies)
  if (ids.length < 2) return null

  // Direct-comparison counts per unordered pair.
  const pairCount = new Map()
  for (const c of comparisons) {
    const key = c.a < c.b ? `${c.a}|${c.b}` : `${c.b}|${c.a}`
    pairCount.set(key, (pairCount.get(key) || 0) + 1)
  }
  const pc = (a, b) => pairCount.get(a < b ? `${a}|${b}` : `${b}|${a}`) || 0

  // Seed: weighted toward less-compared movies.
  const weights = ids.map((id) => 1 + 1 / (1 + (comparisonCount[id] || 0)))
  const total = weights.reduce((s, w) => s + w, 0)
  let r = rng() * total
  let seed = ids[ids.length - 1]
  for (let i = 0; i < ids.length; i++) {
    r -= weights[i]
    if (r <= 0) {
      seed = ids[i]
      break
    }
  }

  // Candidates: graph neighbours of the seed.
  const neigh = (graph.get(seed) || []).map((n) => n.id)
  if (!neigh.length) return null

  // Prefer fewest direct comparisons, then closest rating; sample among top few.
  neigh.sort(
    (x, y) =>
      pc(seed, x) - pc(seed, y) ||
      Math.abs(ratings[x] - ratings[seed]) - Math.abs(ratings[y] - ratings[seed]),
  )
  const top = neigh.slice(0, Math.min(3, neigh.length))
  const second = top[Math.floor(rng() * top.length)]
  return [seed, second]
}