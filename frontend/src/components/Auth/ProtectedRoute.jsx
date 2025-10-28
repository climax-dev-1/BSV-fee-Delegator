import React, { useEffect } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../../stores/authStore'
import LoadingSpinner from '../UI/LoadingSpinner'

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, isLoading, checkAuth, isTokenExpired } = useAuthStore()
  const location = useLocation()
  const [isChecking, setIsChecking] = React.useState(true)

  useEffect(() => {
    const verifyAuth = async () => {
      if (!isAuthenticated || isTokenExpired()) {
        const isValid = await checkAuth()
        if (!isValid) {
          setIsChecking(false)
          return
        }
      }
      setIsChecking(false)
    }

    verifyAuth()
  }, [isAuthenticated, checkAuth, isTokenExpired])

  if (isChecking || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-secondary-50">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  return children
}

export default ProtectedRoute
