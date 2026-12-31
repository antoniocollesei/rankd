import { useRef, useState } from 'react'
import { useStore, exportState } from '../lib/store'
import { useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'
import { getApiKey, setApiKey } from '../lib/tmdb'

export default function Settings({ onClose }) {
  const { state, dispatch } = useStore()
  const { user } = useAuth()
  const [key, setKey] = useState(getApiKey())
  const [saved, setSaved] = useState(false)
  const fileInput = useRef(null)

  function saveKey() {
    setApiKey(key.trim())
    // Mirror the key into the account so it follows the user on other devices.
    if (user) supabase.auth.updateUser({ data: { tmdb_key: key.trim() } })
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  function doExport() {
    const blob = new Blob([exportState(state)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'rankd-backup.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  function doImport(file) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result)
        dispatch({ type: 'IMPORT', state: parsed })
        alert('Backup imported.')
      } catch {
        alert('Invalid backup file.')
      }
    }
    reader.readAsText(file)
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="overlay-panel" onClick={(e) => e.stopPropagation()}>
        <div className="overlay-head">
          <h2>Settings</h2>
          <button className="btn btn-ghost" onClick={onClose}>✕</button>
        </div>

        <section className="settings-section">
          <h3>TMDB API key</h3>
          <p className="muted">
            Used for movie search, posters and recommendations. Stored only in
            this browser. (For a public deploy, set <code>VITE_TMDB_API_KEY</code>{' '}
            at build time and restrict the key to your domain on TMDB.)
          </p>
          <div className="settings-row">
            <input
              type="password"
              className="search-input"
              placeholder="Paste your TMDB API key (v3)"
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
            <button className="btn btn-primary" onClick={saveKey}>
              {saved ? 'Saved ✓' : 'Save'}
            </button>
          </div>
        </section>

        <section className="settings-section">
          <h3>Backup</h3>
          <p className="muted">
            Your library and duels live in this browser. Export a backup, or
            import one to move to another device.
          </p>
          <div className="settings-row">
            <button className="btn" onClick={doExport}>Export JSON</button>
            <button className="btn" onClick={() => fileInput.current.click()}>
              Import JSON
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="application/json"
              hidden
              onChange={(e) => doImport(e.target.files[0])}
            />
          </div>
        </section>

        <section className="settings-section">
          <h3>Danger zone</h3>
          <button
            className="btn btn-danger"
            onClick={() => {
              if (confirm('Erase ALL movies and duels? This cannot be undone.')) {
                dispatch({ type: 'RESET' })
              }
            }}
          >
            Reset all data
          </button>
        </section>
      </div>
    </div>
  )
}