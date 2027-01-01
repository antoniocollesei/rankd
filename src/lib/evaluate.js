// Evaluation helpers for ranking quality / trustworthiness.

/**
 * How well a ranking agrees with recorded duels.
 * Concordant = the higher-scored film is the duel winner.
 * @param {Array} comparisons list of { a, b, winner }
 * @param {Object} scores map id -> number (the ordering being judged)
 */
export function rankingConsistency(comparisons, scores) {
  let concordant = 0
  let decided = 0
  for (const c of comparisons) {
    if (c.winner !== 'a' && c.winner !== 'b') continue
    const winner = c.winner === 'a' ? c.a : c.b
    const loser = c.winner === 'a' ? c.b : c.a
    const sw = scores[winner]
    const sl = scores[loser]
    if (sw == null || sl == null) continue
    decided++
    if (sw > sl) concordant++
    else if (sw === sl) concordant += 0.5
  }
  return {
    concordant,
    decided,
    pct: decided ? Math.round((concordant / decided) * 100) : null,
  }
}