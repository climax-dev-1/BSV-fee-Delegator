import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from './stores/authStore'
import { useWebSocket } from './hooks/useWebSocket'
import Layout from './components/Layout/Layout'
import ProtectedRoute from './components/Auth/ProtectedRoute'

// Pages
import LoginPage from './pages/Auth/LoginPage'
import RegisterPage from './pages/Auth/RegisterPage'
import DashboardPage from './pages/Dashboard/DashboardPage'
import WalletsPage from './pages/Wallets/WalletsPage'
import WalletDetailPage from './pages/Wallets/WalletDetailPage'
import FeeDelegationPage from './pages/FeeDelegation/FeeDelegationPage'
import UTXOFanoutPage from './pages/UTXOFanout/UTXOFanoutPage'
import UTXOPoolPage from './pages/UTXOPool/UTXOPoolPage'
import TransactionsPage from './pages/Transactions/TransactionsPage'
import SettingsPage from './pages/Settings/SettingsPage'
import ProfilePage from './pages/Profile/ProfilePage'
import ApiDocsPage from './pages/ApiDocs/ApiDocsPage'
import NotFoundPage from './pages/NotFoundPage'

function App() {
  const { isAuthenticated, user } = useAuthStore()
  
  // Initialize WebSocket connection when authenticated
  useWebSocket(isAuthenticated)

  return (
    <div className="min-h-screen bg-secondary-50">
      <Routes>
        {/* Public routes */}
        <Route 
          path="/login" 
          element={
            isAuthenticated ? <Navigate to="/dashboard" replace /> : <LoginPage />
          } 
        />
        <Route 
          path="/register" 
          element={
            isAuthenticated ? <Navigate to="/dashboard" replace /> : <RegisterPage />
          } 
        />

        {/* Protected routes */}
        <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          
          {/* Wallet routes */}
          <Route path="wallets" element={<WalletsPage />} />
          <Route path="wallets/:walletId" element={<WalletDetailPage />} />
          
          {/* Fee delegation routes */}
          <Route path="fee-delegation" element={<FeeDelegationPage />} />
          
          {/* UTXO fanout routes */}
          <Route path="utxo-fanout" element={<UTXOFanoutPage />} />
          
          {/* UTXO pool routes */}
          <Route path="utxo-pool" element={<UTXOPoolPage />} />
          
          {/* Transaction routes */}
          <Route path="transactions" element={<TransactionsPage />} />
          
          {/* Settings and profile */}
          <Route path="settings" element={<SettingsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          
          {/* API Documentation */}
          <Route path="api-docs" element={<ApiDocsPage />} />
        </Route>

        {/* 404 route */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </div>
  )
}

export default App
