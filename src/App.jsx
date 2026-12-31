import { useState } from 'react'
import { StoreProvider, useStore } from './lib/store'
import Compare from './components/Compare'
import Library from './components/Library'
import Leaderboard from './components/Leaderboard'
import Recommend from './components/Recommend'
import Settings from './components/Settings'

const TABS = [
  { id: 'rank', label: '⚔️ Rank' },
  { id: 'library', label: '🎬 My movies' },
  { id: 'top', label: '🏆 Leaderboard' },
  { id: 'foryou', label: '✨ For you' },
]

function Shell() {
  const [tab, setTab] = useState('rank')
  const [showSettings, setShowSettings] = useState(false)
  const { state } = useStore()
  const movieCount = Object.keys(state.movies).length

  return (
    <div className="app">
      <header className="header">
        <span className="logo">
          Rankd<span className="logo-dot">.</span>
        </span>
        <span className="tagline">rank movies by duels, not votes</span>
        <button
          className="btn btn-ghost settings-btn"
          onClick={() => setShowSettings(true)}
          title="Settings"
        >
          ⚙️
        </button>
      </header>

      <nav className="tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`tab ${tab === t.id ? 'tab-active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
            {t.id === 'library' && movieCount > 0 && (
              <span className="tab-count">{movieCount}</span>
            )}
          </button>
        ))}
      </nav>

      <main className="main">
        {tab === 'rank' && <Compare />}
        {tab === 'library' && <Library />}
        {tab === 'top' && <Leaderboard />}
        {tab === 'foryou' && <Recommend />}
      </main>

      <footer className="footer">
        Data about movies courtesy of{' '}
        <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">
          TMDB
        </a>
        . This product uses the TMDB API but is not endorsed or certified by TMDB.
      </footer>

      {showSettings && <Settings onClose={() => setShowSettings(false)} />}
    </div>
  )
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  )
}