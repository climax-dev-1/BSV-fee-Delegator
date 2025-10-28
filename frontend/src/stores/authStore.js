import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { authAPI } from '../services/api'
import toast from 'react-hot-toast'

const useAuthStore = create(
  persist(
    (set, get) => ({
      // State
      user: null,
      accessToken: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,

      // Actions
      login: async (credentials) => {
        set({ isLoading: true, error: null })
        try {
          const response = await authAPI.login(credentials)
          const { user, accessToken } = response.data.data
          
          set({
            user,
            accessToken,
            isAuthenticated: true,
            isLoading: false,
            error: null
          })
          
          toast.success(`Welcome back, ${user.firstName}!`)
          return { success: true }
        } catch (error) {
          const errorMessage = error.response?.data?.error || 'Login failed'
          set({ 
            isLoading: false, 
            error: errorMessage,
            isAuthenticated: false,
            user: null,
            accessToken: null
          })
          toast.error(errorMessage)
          return { success: false, error: errorMessage }
        }
      },

      register: async (userData) => {
        set({ isLoading: true, error: null })
        try {
          const response = await authAPI.register(userData)
          const { user } = response.data.data
          
          set({
            isLoading: false,
            error: null
          })
          
          toast.success('Registration successful! Please check your email to verify your account.')
          return { success: true, user }
        } catch (error) {
          const errorMessage = error.response?.data?.error || 'Registration failed'
          set({ 
            isLoading: false, 
            error: errorMessage 
          })
          toast.error(errorMessage)
          return { success: false, error: errorMessage }
        }
      },

      logout: async () => {
        set({ isLoading: true })
        try {
          await authAPI.logout()
        } catch (error) {
          console.error('Logout error:', error)
        } finally {
          set({
            user: null,
            accessToken: null,
            isAuthenticated: false,
            isLoading: false,
            error: null
          })
          toast.success('Logged out successfully')
        }
      },

      refreshToken: async () => {
        try {
          const response = await authAPI.refreshToken()
          const { accessToken } = response.data.data
          
          set({ accessToken })
          return { success: true, accessToken }
        } catch (error) {
          // If refresh fails, logout user
          get().logout()
          return { success: false }
        }
      },

      updateProfile: async (profileData) => {
        set({ isLoading: true, error: null })
        try {
          const response = await authAPI.updateProfile(profileData)
          const { user } = response.data.data
          
          set({
            user,
            isLoading: false,
            error: null
          })
          
          toast.success('Profile updated successfully')
          return { success: true, user }
        } catch (error) {
          const errorMessage = error.response?.data?.error || 'Profile update failed'
          set({ 
            isLoading: false, 
            error: errorMessage 
          })
          toast.error(errorMessage)
          return { success: false, error: errorMessage }
        }
      },

      changePassword: async (passwordData) => {
        set({ isLoading: true, error: null })
        try {
          await authAPI.changePassword(passwordData)
          
          set({
            isLoading: false,
            error: null
          })
          
          toast.success('Password changed successfully')
          return { success: true }
        } catch (error) {
          const errorMessage = error.response?.data?.error || 'Password change failed'
          set({ 
            isLoading: false, 
            error: errorMessage 
          })
          toast.error(errorMessage)
          return { success: false, error: errorMessage }
        }
      },

      checkAuth: async () => {
        const { accessToken } = get()
        if (!accessToken) return false

        try {
          const response = await authAPI.checkAuth()
          const { user } = response.data.data
          
          set({
            user,
            isAuthenticated: true
          })
          
          return true
        } catch (error) {
          // Token is invalid, try to refresh
          const refreshResult = await get().refreshToken()
          return refreshResult.success
        }
      },

      clearError: () => set({ error: null }),

      // Utility functions
      getAuthHeader: () => {
        const { accessToken } = get()
        return accessToken ? `Bearer ${accessToken}` : null
      },

      isTokenExpired: () => {
        const { accessToken } = get()
        if (!accessToken) return true

        try {
          const payload = JSON.parse(atob(accessToken.split('.')[1]))
          const currentTime = Date.now() / 1000
          return payload.exp < currentTime
        } catch (error) {
          return true
        }
      }
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        isAuthenticated: state.isAuthenticated
      })
    }
  )
)

export { useAuthStore }
