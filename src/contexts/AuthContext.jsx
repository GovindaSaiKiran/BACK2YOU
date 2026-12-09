import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { auth, firebaseConfigError, isFirebaseConfigured } from '../lib/firebase'
import { fetchUserProfile, signOutUser } from '../services/authService'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(isFirebaseConfigured)

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      return undefined
    }

    const unsubscribe = onAuthStateChanged(
      auth,
      async (firebaseUser) => {
        setUser(firebaseUser)
        if (firebaseUser) {
          try {
            const userProfile = await fetchUserProfile(firebaseUser.uid)
            setProfile(userProfile)
          } catch {
            setProfile(null)
          }
        } else {
          setProfile(null)
        }
        setLoading(false)
      },
      (error) => {
        console.error('[BACK2YOU Auth] Failed to observe auth state:', error)
        setLoading(false)
      },
    )

    return () => unsubscribe()
  }, [])

  const refreshProfile = useCallback(async () => {
    if (!auth?.currentUser) return null
    try {
      const userProfile = await fetchUserProfile(auth.currentUser.uid)
      setProfile(userProfile)
      return userProfile
    } catch {
      return null
    }
  }, [])

  const value = {
    user,
    profile,
    loading,
    isAuthenticated: Boolean(user),
    isFirebaseConfigured,
    firebaseConfigError,
    refreshProfile,
    signOut: signOutUser,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return ctx
}
