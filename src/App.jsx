import { useEffect, useState } from 'react'
import { AuthProvider, useAuth } from './lib/auth'
import { StoreProvider, useStore } from './lib/store'
import { getApiKey, setApiKey } from './lib/tmdb'
import Compare from './components/Compare'
import Library from './components/Library'
import Leaderboard from './components/Leaderboard'
import Recommend from './components/Recommend'
import Settings from './components/Settings'
import Login from './components/Login'
import Search from './components/Search'
import Profile from './components/Profile'

const TABS = [
  { id: 'rank', label: '⚔️ Rank' },
  { id: 'library', label: '🎬 My movies' },
  { id: 'top', label: '🏆 Leaderboard' },
  { id: 'search', label: '🔎 Search' },
  { id: 'profile', label: '👤 Profile' },
  { id: 'foryou', label: '✨ For you' },
]

function Shell() {
  const [tab, setTab] = useState('rank')
  const [showSettings, setShowSettings] = useState(false)
  const [showLogin, setShowLogin] = useState(false)
  const { state } = useStore()
  const { user, signOut } = useAuth()
  const movieCount = Object.keys(state.movies).length
  const uname = user?.user_metadata?.username || user?.email

  // Sync the TMDB API key from the account so it follows the user across devices.
  useEffect(() => {
    if (!user) return
    const metaKey = user.user_metadata?.tmdb_key
    if (metaKey && metaKey !== getApiKey()) setApiKey(metaKey)
  }, [user])

  return (
    <div className="app">
      <header className="header">
        <span className="logo">
          Rankd<span className="logo-dot">.</span>
        </span>
        <span className="tagline">rank movies by duels, not votes</span>

        {user ? (
          <div className="account">
            <span className="account-email" title={user.email}>
              {uname}
            </span>
            <button className="btn btn-ghost btn-small" onClick={signOut}>
              Sign out
            </button>
          </div>
        ) : (
          <button className="btn btn-ghost" onClick={() => setShowLogin(true)}>
            Sign in
          </button>
        )}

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
        {tab === 'search' && <Search />}
        {tab === 'profile' && <Profile />}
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
      {showLogin && <Login onClose={() => setShowLogin(false)} />}
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <StoreProvider>
        <Shell />
      </StoreProvider>
    </AuthProvider>
  )
}