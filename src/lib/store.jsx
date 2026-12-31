// Data layer. Today everything lives in localStorage (single-device MVP);
// this module is the single place to swap for a real backend (e.g. Supabase)
// later: components only talk to `useStore()`.

import {
  createContext,
  useContext,
  useEffect,
  useReducer,
} from 'react'

const STORAGE_KEY = 'rankd.state.v1'

const initialState = {
  movies: {}, // id -> { id, title, year, poster_path, category, addedAt }
  comparisons: [], // { a, b, winner: 'a'|'b'|'none', at }
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return initialState
    const parsed = JSON.parse(raw)
    return {
      movies: parsed.movies || {},
      comparisons: parsed.comparisons || [],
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
    case 'IMPORT': {
      const s = action.state
      if (!s || typeof s !== 'object' || !s.movies) return state
      return {
        movies: s.movies,
        comparisons: Array.isArray(s.comparisons) ? s.comparisons : [],
      }
    }
    case 'RESET':
      return initialState
    default:
      return state
  }
}

const StoreContext = createContext(null)

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, load)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }, [state])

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