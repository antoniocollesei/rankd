import { useState } from 'react'
import { useStore } from '../lib/store'
import {
  searchMovies,
  posterUrl,
  NoKeyError,
  toMovie,
} from '../lib/tmdb'

export default function BulkImport({ onClose }) {
  const { dispatch } = useStore()
  const [input, setInput] = useState('')
  const [status, setStatus] = useState('idle') // idle | parsing | searching | done | error
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState(null)

  const getCategoryFromRating = (rating) => {
    const num = parseFloat(rating)
    if (isNaN(num)) return 'meh'
    // Adattabile a Letterboxd (1-5) o IMDb (1-10)
    // Se il voto è alto (> 4 su 5 o > 7 su 10) -> Loved
    if (num >= 4.0 && num <= 5.0) return 'good'
    if (num >= 7.0 && num <= 10.0) return 'good'
    if (num <= 2.5 && num <= 5.0) return 'bad'
    if (num <= 5.0 && num <= 10.0) return 'bad'
    return 'meh'
  }

  async function handleImport() {
    if (!input.trim()) return
    setStatus('parsing')
    setError(null)
    setProgress(0)

    try {
      const lines = input.split('\n').filter(l => l.trim()).map(l => l.trim())
      const tasks = lines.map(line => {
        const parts = line.split(/[-:]|(\s\d+\.?\d*)/)
        const ratingMatch = line.match(/(\d+\.?\d*)$/)
        const rating = ratingMatch ? ratingMatch[1] : null
        const title = line.replace(ratingMatch ? ratingMatch[0] : '', '').replace(/[-:]/g, '').trim()
        return { title, rating }
      })

      const results = []
      for (let i = 0; i < tasks.length; i++) {
        const { title, rating } = tasks[i]
        setStatus('searching')
        
        try {
          const found = await searchMovies(title)
          if (found.length > 0) {
            const bestMatch = found[0]
            const category = rating ? getCategoryFromRating(rating) : 'meh'
            results.push(toMovie(bestMatch, category))
          }
        } catch (e) {
          console.error(`Failed to find: ${title}`, e)
        }
        
        setProgress(Math.round(((i + 1) / tasks.length) * 100))
      }

      const currentMovies = Object.values(dispatch.state.movies)
      const existingIds = new Set(currentMovies.map(m => m.id))
      
      const newMovies = results.filter(m => !existingIds.has(m.id))
      
      newMovies.forEach(m => {
        dispatch({ type: 'ADD_MOVIE', movie: m })
      })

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
          Paste a list of titles from your Letterboxd diary, IMDb list, or any text source. 
          <br /><br />
          Format examples:<br />
          <code className="mono">The Godfather</code><br />
          <code className="mono">Interstellar - 4.5</code><br />
          <code className="mono">Pulp Fiction - 8.5</code>
        </p>
        
        <textarea
          className="search-input"
          placeholder="Paste your titles here..."
          rows={10}
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />

        <div className="import-actions">
          <button 
            className="btn btn-primary" 
            onClick={handleImport}
            disabled={status === 'searching' || status === 'parsing'}
          >
            {status === 'idle' ? 'Start Import' : `Importing ${status}... (${progress}%)`}
          </button>
          {status === 'error' && <p className="error-box">{error}</p>}
        </div>
      </div>
    </div>
  )
}