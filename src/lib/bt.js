// Classic Elo ranking (chess-style).
//
// Each movie starts with an initial score based on its category:
//   - Loved  → 1500
//   - Okay   → 1000
//   - Disliked → 500
//
// Every duel updates the scores using the standard Elo formula:
//   - Expected score: E_A = 1 / (1 + 10^((R_B - R_A) / 400))
//   - Rating change:  ΔR = K × (S - E)
//     where S = 1 (win), 0 (loss), or 0.5 (draw / "don't know")
//
// So beating a stronger opponent gains more points than beating a weaker one,
// and the magnitude depends on the rating difference — exactly like chess.

export const CATEGORIES = ['good', 'meh', 'bad']

export const CATEGORY_LABELS = {
  good: 'Loved it',
  meh: 'It was okay',
  bad: "Didn't like it",
}

// Starting Elo score per category.
export const INITIAL_RATING = {
  good: 1500,
  meh: 1000,
  bad: 500,
}

// K-factor: how much a single duel can change a rating.
// 32 is the classic chess value; feels right for ~700 movies.
export const K_FACTOR = 32

/**
 * Compute Elo ratings for all movies.
 * @param {Object} movies      map id -> { category, ... }
 * @param {Array}  comparisons list of { a, b, winner: 'a'|'b'|'none' }
 * @returns {{ ratings: Object<string, number>, comparisonCount: Object<string, number> }}
 */
export function computeRatings(movies, comparisons) {
  const ids = Object.keys(movies)
  /** @type {Object<string, number>} */
  const ratings = {}
  /** @type {Object<string, number>} */
  const comparisonCount = {}
  if (ids.length === 0) return { ratings, comparisonCount }

  // Initialize with category-based starting ratings.
  for (const id of ids) {
    ratings[id] = INITIAL_RATING[movies[id].category] ?? 1000
    comparisonCount[id] = 0
  }

  // Apply each duel in chronological order.
  for (const c of comparisons) {
    const { a, b, winner } = c
    if (ratings[a] === undefined || ratings[b] === undefined) continue

    comparisonCount[a]++
    comparisonCount[b]++

    // Expected scores.
    const expectedA = 1 / (1 + Math.pow(10, (ratings[b] - ratings[a]) / 400))
    const expectedB = 1 - expectedA

    // Actual scores.
    let scoreA, scoreB
    if (winner === 'a') {
      scoreA = 1
      scoreB = 0
    } else if (winner === 'b') {
      scoreA = 0
      scoreB = 1
    } else {
      // "don't know" → draw (0.5 each).
      scoreA = 0.5
      scoreB = 0.5
    }

    // Update ratings.
    ratings[a] += K_FACTOR * (scoreA - expectedA)
    ratings[b] += K_FACTOR * (scoreB - expectedB)
  }

  return { ratings, comparisonCount }
}

/**
 * Expected win probability of a movie with rating `rA` against one with `rB`.
 * (Kept for UI compatibility — e.g. "expected win rate vs average movie".)
 */
export function expectedScore(ratingA, ratingB = 1000) {
  return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400))
}

/** A movie is "provisional" until it has taken part in enough real duels. */
export const PROVISIONAL_THRESHOLD = 5