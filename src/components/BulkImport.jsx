import { useState } from 'react'
import { useStore } from '../lib/store'
import { searchMovies, toMovie } from '../lib/tmdb'

// ---- Rating distribution helpers -------------------------------------------
//
// Instead of fixed thresholds, we split the imported ratings into three
// equal-density groups (terciles) of the observed distribution. The bottom
// third becomes "bad", the middle third "meh", the top third "good". Each
// category maps to a starting Elo score (500 / 1000 / 1500); duels then move
// points chess-style. We also store a continuous prior in [0, 1] used only to
// order films sensibly within a category in the initial draft.

/** Parse one input line into { title, rating }. Supports CSV and "Title - 4.5". */
function parseLine(line) {
  // CSV format: Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date
  if (line.includes(',') && line.split(',').length >= 5) {
    const parts = line.split(',')
    const title = (parts[1] || '').trim()
    const ratingRaw = (parts[4] || '').trim()
    const rating = ratingRaw !== '' ? parseFloat(ratingRaw) : null
    return { title, rating: rating !== null && !isNaN(rating) ? rating : null }
  }
  // Fallback: a trailing number is treated as the rating, e.g. "Interstellar - 4.5"
  const ratingMatch = line.match(/[-:]?\s*(\d+(?:\.\d+)?)\s*$/)
  if (ratingMatch) {
    const rating = parseFloat(ratingMatch[1])
    const title = line.slice(0, ratingMatch.index).replace(/[-:]\s*$/, '').trim()
    return { title, rating: isNaN(rating) ? null : rating }
  }
  return { title: line.trim(), rating: null }
}

/** Compute terciles and range of a list of numeric ratings. */
function analyzeDistribution(ratings) {
  if (ratings.length === 0) return null
  const sorted = [...ratings].sort((a, b) => a - b)
  const n = sorted.length
  const quantile = (p) => {
    const idx = (n - 1) * p
    const lo = Math.floor(idx)
    const hi = Math.ceil(idx)
    if (lo === hi) return sorted[lo]
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo)
  }
  return {
    q1: quantile(1 / 3),
    q2: quantile(2 / 3),
    min: sorted[0],
    max: sorted[n - 1],
    count: n,
  }
}

/** Map a rating to a category using the terciles of the distribution. */
function categoryFromDistribution(rating, dist) {
  if (!dist || dist.count < 3) return 'meh'
  if (rating <= dist.q1) return 'bad'
  if (rating <= dist.q2) return 'meh'
  return 'good'
}

/** Normalized prior score in [0, 1] based on the rating's position in the range. */
function priorFromDistribution(rating, dist) {
  if (!dist || dist.max === dist.min) return 0.5
  const p = (rating - dist.min) / (dist.max - dist.min)
  return Math.max(0, Math.min(1, p))
}

export default function BulkImport({ onClose }) {
  const { state, dispatch } = useStore()
  const [input, setInput] = useState('')
  const [status, setStatus] = useState('idle') // idle | parsing | searching | done | error
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState(null)

  async function handleImport(data = input) {
    if (!data || (typeof data === 'string' && !data.trim())) return
    setStatus('parsing')
    setError(null)
    setProgress(0)

    try {
      // 1. Parse every row into { title, rating }.
      const text = typeof data === 'string' ? data : await data.text()
      const lines = text.split('\n').filter((l) => l.trim()).map((l) => l.trim())
      const tasks = lines.map(parseLine)

      // 2. Analyze the rating distribution (terciles + range).
      const numericRatings = tasks
        .map((t) => t.rating)
        .filter((r) => typeof r === 'number' && !isNaN(r))
      const dist = analyzeDistribution(numericRatings)

      // 3. Assign category + continuous prior to each movie.
      for (const t of tasks) {
        if (typeof t.rating === 'number' && !isNaN(t.rating)) {
          t.category = categoryFromDistribution(t.rating, dist)
          t.prior = priorFromDistribution(t.rating, dist)
        } else {
          t.category = 'meh'
          t.prior = 0.5
        }
      }

      // 4. Search TMDB for each title and build movie objects.
      const results = []
      for (let i = 0; i < tasks.length; i++) {
        const { title, category, prior } = tasks[i]
        if (!title) continue

        setStatus('searching')
        try {
          const found = await searchMovies(title)
          if (found.length > 0) {
            results.push(toMovie(found[0], category, prior))
          }
        } catch (e) {
          console.error(`Failed to find: ${title}`, e)
        }

        setProgress(Math.round(((i + 1) / tasks.length) * 100))
      }

      // 5. Skip duplicates and add the rest.
      const existingIds = new Set(Object.values(state.movies).map((m) => m.id))
      const newMovies = results.filter((m) => !existingIds.has(m.id))
      newMovies.forEach((m) => dispatch({ type: 'ADD_MOVIE', movie: m }))

      setStatus('done')
      setInput('')
      setTimeout(() => setStatus('idle'), 3000)
    } catch (err) {
      console.error(err)
      setError('An error occurred during import.')
      setStatus('error')
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="overlay-panel" onClick={(e) => e.stopPropagation()}>
        <div className="overlay-head">
          <h2>Bulk Import</h2>
          <button className="btn btn-ghost" onClick={onClose}>✕</button>
        </div>

        <p className="muted">
          Import your watch history from a Letterboxd / IMDb export (CSV) or a
          simple list. Ratings are split into three equal groups (Loved / Okay /
          Disliked) based on their distribution, and each film gets an initial
          score that duels will refine.
          <br /><br />
          Supported formats:<br />
          <code className="mono">Date,Name,Year,URI,Rating,…</code> (CSV)<br />
          <code className="mono">Interstellar - 4.5</code><br />
          <code className="mono">Pulp Fiction</code>
        </p>

        <div className="file-upload-container">
          <input
            type="file"
            accept=".csv,.txt"
            className="file-input"
            onChange={(e) => {
              const file = e.target.files[0]
              if (file) {
                handleImport(file)
              }
            }}
          />
        </div>

        <textarea
          className="search-input"
          placeholder="Paste your titles here…"
          rows={10}
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />

        <div className="import-actions">
          <button
            className="btn btn-primary"
            onClick={() => handleImport(input)}
            disabled={status === 'searching' || status === 'parsing'}
          >
            {status === 'idle' ? 'Start Import' : `Importing ${status}… (${progress}%)`}
          </button>
          {status === 'error' && <p className="error-box">{error}</p>}
        </div>
      </div>
    </div>
  )
}