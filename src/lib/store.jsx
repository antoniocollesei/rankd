// Data layer. Local-first (localStorage) with optional cloud sync via
// Supabase: when a user is logged in, mutations are mirrored to their private
// tables (RLS-protected) and the cloud state is loaded on login.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
} from 'react'
import { supabase } from './supabase'
import { useAuth } from './auth'

const STORAGE_KEY = 'rankd.state.v1'

const initialState = {
  movies: {}, // id -> { id, title, year, poster_path, category, prior, addedAt }
  comparisons: [], // { a, b, winner: 'a'|'b'|'none', at }
  dismissed: {}, // recommended id -> true (user said "not interested")
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return initialState
    const parsed = JSON.parse(raw)
    return {
      movies: parsed.movies || {},
      comparisons: parsed.comparisons || [],
      dismissed: parsed.dismissed || {},
    }
  } catch {
    return initialState
  }
}

function reducer(state, action) {
  switch (action.type) {
    case 'ADD_MOVIE': {
      const movie = action.movie
      if (state.movies[movie.id]) return state
      return { ...state, movies: { ...state.movies, [movie.id]: movie } }
    }
    case 'REMOVE_MOVIE': {
      const movies = { ...state.movies }
      delete movies[action.id]
      return {
        ...state,
        movies,
        comparisons: state.comparisons.filter(
          (c) => c.a !== action.id && c.b !== action.id,
        ),
      }
    }
    case 'SET_CATEGORY': {
      const movie = state.movies[action.id]
      if (!movie) return state
      return {
        ...state,
        movies: {
          ...state.movies,
          [action.id]: { ...movie, category: action.category },
        },
      }
    }
    case 'ADD_COMPARISON': {
      const { a, b, winner } = action
      if (!state.movies[a] || !state.movies[b]) return state
      return {
        ...state,
        comparisons: [
          ...state.comparisons,
          { a, b, winner, at: Date.now() },
        ],
      }
    }
    case 'HYDRATE_CLOUD': {
      return { movies: action.movies, comparisons: action.comparisons, dismissed: state.dismissed }
    }
    case 'ENRICH_GENRES': {
      const movies = { ...state.movies }
      for (const [id, gids] of Object.entries(action.genres)) {
        if (movies[id] && !movies[id].genre_ids) {
          movies[id] = { ...movies[id], genre_ids: gids }
        }
      }
      return { ...state, movies }
    }
    case 'DISMISS_MOVIE': {
      return { ...state, dismissed: { ...state.dismissed, [action.id]: true } }
    }
    case 'CLEAR_DISMISS': {
      return { ...state, dismissed: {} }
    }
    case 'IMPORT': {
      const s = action.state
      if (!s || typeof s !== 'object' || !s.movies) return state
      return {
        movies: s.movies,
        comparisons: Array.isArray(s.comparisons) ? s.comparisons : [],
        dismissed: s.dismissed || {},
      }
    }
    case 'RESET':
      return initialState
    default:
      return state
  }
}

// ---- Cloud helpers ---------------------------------------------------------

function movieToRow(m, userId) {
  return {
    id: m.id,
    user_id: userId,
    title: m.title,
    year: m.year || null,
    poster_path: m.poster_path || null,
    category: m.category,
    prior: m.prior ?? null,
    added_at: m.addedAt || Date.now(),
  }
}

function rowToMovie(r) {
  return {
    id: r.id,
    title: r.title,
    year: r.year || '',
    poster_path: r.poster_path || null,
    category: r.category,
    prior: r.prior ?? undefined,
    addedAt: r.added_at || 0,
  }
}

async function pushAll(state, userId) {
  const movies = Object.values(state.movies).map((m) => movieToRow(m, userId))
  if (movies.length) await supabase.from('movies').upsert(movies)
  const comps = state.comparisons.map((c) => ({
    user_id: userId,
    movie_a: c.a,
    movie_b: c.b,
    winner: c.winner,
    at: c.at || Date.now(),
  }))
  if (comps.length) await supabase.from('comparisons').insert(comps)
}

// Mirror a local mutation to the cloud (fire-and-forget).
async function syncAction(action, user) {
  if (!user) return
  try {
    switch (action.type) {
      case 'ADD_MOVIE':
        await supabase.from('movies').upsert(movieToRow(action.movie, user.id))
        break
      case 'REMOVE_MOVIE':
        await supabase
          .from('comparisons')
          .delete()
          .or(`movie_a.eq.${action.id},movie_b.eq.${action.id}`)
        await supabase.from('movies').delete().eq('id', action.id)
        break
      case 'SET_CATEGORY':
        await supabase
          .from('movies')
          .update({ category: action.category })
          .eq('id', action.id)
        break
      case 'ADD_COMPARISON':
        await supabase.from('comparisons').insert({
          user_id: user.id,
          movie_a: action.a,
          movie_b: action.b,
          winner: action.winner,
          at: action.at || Date.now(),
        })
        break
      case 'RESET':
        await supabase.from('comparisons').delete().not('id', 'is', null)
        await supabase.from('movies').delete().not('id', 'is', null)
        break
      default:
        break
    }
  } catch (e) {
    console.error('cloud sync failed', e)
  }
}

// ---- Provider --------------------------------------------------------------

const StoreContext = createContext(null)

export function StoreProvider({ children }) {
  const [state, baseDispatch] = useReducer(reducer, undefined, load)
  const { user } = useAuth()
  const userRef = useRef(user)
  userRef.current = user

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }, [state])

  // On login: load cloud data, or migrate local data up if cloud is empty.
  useEffect(() => {
    if (!user) return
    let cancelled = false
    ;(async () => {
      try {
        const [{ data: mrows }, { data: crows }] = await Promise.all([
          supabase.from('movies').select('*'),
          supabase.from('comparisons').select('*'),
        ])
        if (cancelled) return
        const cloudMovies = {}
        for (const r of mrows || []) cloudMovies[r.id] = rowToMovie(r)
        const cloudComparisons = (crows || []).map((r) => ({
          a: r.movie_a,
          b: r.movie_b,
          winner: r.winner,
          at: r.at,
        }))
        if (Object.keys(cloudMovies).length === 0) {
          const local = load()
          if (Object.keys(local.movies).length > 0) await pushAll(local, user.id)
        } else {
          baseDispatch({
            type: 'HYDRATE_CLOUD',
            movies: cloudMovies,
            comparisons: cloudComparisons,
          })
        }
      } catch (e) {
        console.error('cloud load failed', e)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [user])

  const dispatch = useCallback((action) => {
    baseDispatch(action)
    syncAction(action, userRef.current)
  }, [])

  return (
    <StoreContext.Provider value={{ state, dispatch }}>
      {children}
    </StoreContext.Provider>
  )
}

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside <StoreProvider>')
  return ctx
}

export function exportState(state) {
  return JSON.stringify(state, null, 2)
}