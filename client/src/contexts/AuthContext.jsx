import { createContext, useContext, useEffect, useState } from 'react'
import {
  checkAuth as checkAuthService,
  login as loginService,
  register as registerService,
  logout as logoutService,
  verifyEmail as verifyEmailService,
  resendVerification as resendVerificationService,
  authenticateWithGoogle as authenticateWithGoogleService,
} from '../services/auth'
import { pingPresence } from '../services/users'
import { completeOnboarding as completeOnboardingService } from '../services/profile'

const PRESENCE_PING_INTERVAL_MS = 3 * 60 * 1000

export const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [isLoading, setIsLoading] = useState(true)

  const isAuthenticated = !!user
  const isEmailVerified = !!user?.emailVerified

  useEffect(() => {
    let cancelled = false

    const restoreSession = async () => {
      try {
        const { isAuthenticated, user } = await checkAuthService()
        if (!cancelled) {
          setUser(isAuthenticated ? user : null)
        }
      } catch {
        if (!cancelled) {
          setUser(null)
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    restoreSession()

    return () => {
      cancelled = true
    }
  }, [])

  // Keep presence active while the user is signed in and the tab is visible.
  // Initial activity is recorded on GET /api/auth/me; this interval and
  // visibility listener refresh it every 3 minutes and on tab refocus.
  useEffect(() => {
    if (!isAuthenticated || typeof document === 'undefined') return undefined

    let active = true
    const sendHeartbeat = () => {
      if (!active || document.visibilityState !== 'visible') return
      void pingPresence().catch(() => {
        // Presence pings are best-effort and must never surface errors.
      })
    }

    const intervalId = setInterval(sendHeartbeat, PRESENCE_PING_INTERVAL_MS)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat()
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      active = false
      clearInterval(intervalId)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [isAuthenticated])

  const login = async (credentials) => {
    const response = await loginService(credentials)
    setUser(response.user)
    return response
  }

  const loginWithGoogle = async (payload) => {
    const response = await authenticateWithGoogleService(payload)
    if (response?.user) {
      setUser(response.user)
    }
    return response
  }

  const register = async (userData) => {
    const response = await registerService(userData)
    // Registration creates an authenticated session automatically per backend
    // contract. The user is authenticated but not yet email-verified.
    setUser(response.user)
    return response
  }

  const logout = async () => {
    try {
      await logoutService()
    } finally {
      setUser(null)
    }
  }

  const verifyEmail = async (token) => {
    const response = await verifyEmailService(token)
    setUser(response.user)
    return response
  }

  const resendVerification = async () => {
    const response = await resendVerificationService()
    return response
  }

  const updateUser = (nextUser) => {
    if (!nextUser) return
    setUser((current) => ({ ...(current || {}), ...nextUser }))
  }

  const completeOnboarding = async () => {
    const updatedUser = await completeOnboardingService()
    setUser((current) => ({
      ...(current || {}),
      ...(updatedUser || {}),
      onboardingCompleted: true,
    }))
    return updatedUser
  }

  const value = {
    user,
    isAuthenticated,
    isEmailVerified,
    isLoading,
    login,
    loginWithGoogle,
    register,
    logout,
    verifyEmail,
    resendVerification,
    updateUser,
    completeOnboarding,
    checkAuth: checkAuthService,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
