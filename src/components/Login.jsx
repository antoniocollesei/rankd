import { useState } from 'react'
import { useAuth } from '../lib/auth'

export default function Login({ onClose }) {
  const { signInWithGoogle, signInWithMagicLink } = useAuth()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function google() {
    setBusy(true)
    setError(null)
    const { error } = await signInWithGoogle()
    setBusy(false)
    if (error) setError(error.message)
  }

  async function magic() {
    if (!email.trim()) return
    setBusy(true)
    setError(null)
    const { error } = await signInWithMagicLink(email.trim())
    setBusy(false)
    if (error) setError(error.message)
    else setSent(true)
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="overlay-panel login-panel" onClick={(e) => e.stopPropagation()}>
        <div className="overlay-head">
          <h2>Sign in to Rankd</h2>
          <button className="btn btn-ghost" onClick={onClose}>✕</button>
        </div>

        <p className="muted login-tagline">
          Sync your library and duels across devices, and get recommendations
          from players with similar taste.
        </p>

        <button className="btn btn-google" onClick={google} disabled={busy}>
          <span className="google-g">G</span>
          Continue with Google
        </button>

        <div className="login-divider"><span>or</span></div>

        {sent ? (
          <p className="login-sent">
            ✓ Check your inbox — we sent a magic link to <strong>{email}</strong>.
          </p>
        ) : (
          <div className="login-magic">
            <input
              type="email"
              className="search-input"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button className="btn" onClick={magic} disabled={busy || !email.trim()}>
              Email me a link
            </button>
          </div>
        )}

        {error && <p className="error-box">{error}</p>}
      </div>
    </div>
  )
}