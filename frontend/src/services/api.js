import axios from 'axios'
import toast from 'react-hot-toast'

// Create axios instance
const api = axios.create({
  baseURL: '/api',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0',
  },
})

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    // Get token from auth store
    const authStore = JSON.parse(localStorage.getItem('auth-storage') || '{}')
    const token = authStore.state?.accessToken

    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }

    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => {
    // Handle 304 Not Modified responses as successful
    if (response.status === 304) {
      // Return the cached response data if available
      return response
    }
    return response
  },
  async (error) => {
    const originalRequest = error.config

    // Handle 401 errors (unauthorized)
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true

      // Don't try to refresh token for login/register requests
      if (originalRequest.url?.includes('/auth/login') || 
          originalRequest.url?.includes('/auth/register') ||
          originalRequest.url?.includes('/auth/refresh')) {
        return Promise.reject(error)
      }

      try {
        // Try to refresh token
        const response = await api.post('/auth/refresh')
        const { accessToken } = response.data.data

        // Update token in localStorage
        const authStore = JSON.parse(localStorage.getItem('auth-storage') || '{}')
        if (authStore.state) {
          authStore.state.accessToken = accessToken
          localStorage.setItem('auth-storage', JSON.stringify(authStore))
        }

        // Retry original request with new token
        originalRequest.headers.Authorization = `Bearer ${accessToken}`
        return api(originalRequest)
      } catch (refreshError) {
        // Refresh failed, redirect to login
        localStorage.removeItem('auth-storage')
        if (window.location.pathname !== '/login') {
          window.location.href = '/login'
        }
        return Promise.reject(refreshError)
      }
    }

    // Handle other errors
    if (error.response?.status >= 500) {
      toast.error('Server error. Please try again later.')
    } else if (error.response?.status === 429) {
      toast.error('Too many requests. Please slow down.')
    } else if (error.code === 'ECONNABORTED') {
      toast.error('Request timeout. Please try again.')
    } else if (!error.response) {
      toast.error('Network error. Please check your connection.')
    }

    return Promise.reject(error)
  }
)

// Auth API
export const authAPI = {
  login: (credentials) => api.post('/auth/login', credentials),
  register: (userData) => api.post('/auth/register', userData),
  logout: () => api.post('/auth/logout'),
  refreshToken: () => api.post('/auth/refresh'),
  checkAuth: () => api.get('/auth/check'),
  updateProfile: (profileData) => api.put('/auth/profile', profileData),
  changePassword: (passwordData) => api.post('/auth/change-password', passwordData),
  requestPasswordReset: (email) => api.post('/auth/request-password-reset', { email }),
  resetPassword: (data) => api.post('/auth/reset-password', data),
  verifyEmail: (token) => api.get(`/auth/verify-email/${token}`),
}

// Wallet API
export const walletAPI = {
  getWallets: () => api.get(`/wallets?_t=${Date.now()}`),
  getWallet: (walletId) => api.get(`/wallets/${walletId}`),
  createWallet: (walletData) => api.post('/wallets', walletData),
  importWallet: (walletData) => api.post('/wallets/import', walletData),
  importWalletFromXprv: (walletData) => api.post('/wallets/import-xprv', walletData),
  deleteWallet: (walletId) => api.delete(`/wallets/${walletId}`),
  generateAddress: (walletId, data) => api.post(`/wallets/${walletId}/addresses`, data),
  updateBalance: (walletId) => api.put(`/wallets/${walletId}/balance`),
  getUTXOs: (walletId) => api.get(`/wallets/${walletId}/utxos`),
  getTransactions: (walletId, params) => api.get(`/wallets/${walletId}/transactions`, { params }),
  getStats: (walletId) => api.get(`/wallets/${walletId}/stats`),
}

// Fee Delegation API
export const feeDelegationAPI = {
  createRequest: (requestData) => api.post('/fee-delegation/requests', requestData),
  getRequests: (params) => api.get('/fee-delegation/requests', { params }),
  getRequest: (requestId) => api.get(`/fee-delegation/requests/${requestId}`),
  processRequest: (requestId, data) => api.post(`/fee-delegation/requests/${requestId}/process`, data),
  cancelRequest: (requestId) => api.post(`/fee-delegation/requests/${requestId}/cancel`),
  getFeeEstimation: (params) => api.get('/fee-delegation/fee-estimation', { params }),
  getDelegatorStatus: () => api.get('/fee-delegation/delegator/status'),
  getStats: () => api.get('/fee-delegation/stats'),
}

// UTXO Fanout API
export const utxoFanoutAPI = {
  createRequest: (requestData) => api.post('/utxo-fanout/requests', requestData),
  getRequests: (params) => api.get('/utxo-fanout/requests', { params }),
  getRequest: (requestId) => api.get(`/utxo-fanout/requests/${requestId}`),
  executeRequest: (requestId) => api.post(`/utxo-fanout/requests/${requestId}/execute`),
  cancelRequest: (requestId) => api.post(`/utxo-fanout/requests/${requestId}/cancel`),
  previewFanout: (requestData) => api.post('/utxo-fanout/preview', requestData),
  getFanoutPatterns: () => api.get('/utxo-fanout/patterns'),
  validateFanout: (requestData) => api.post('/utxo-fanout/validate', requestData),
  getStats: (params) => api.get('/utxo-fanout/stats', { params }),
}

// Transactions API
export const transactionsAPI = {
  getAllTransactions: (params) => api.get('/transactions', { params }),
  getUserTransactions: (params) => api.get('/transactions/user', { params }),
  getWalletTransactions: (walletId, params) => api.get(`/wallets/${walletId}/transactions`, { params }),
  getTransaction: (txid) => api.get(`/transactions/${txid}`),
  searchTransactions: (params) => api.get('/transactions/search', { params }),
  getTransactionStats: (params) => api.get('/transactions/stats', { params }),
}

// Blockchain API
export const blockchainAPI = {
  getChainInfo: () => api.get('/blockchain/info'),
  getAddressInfo: (address) => api.get(`/blockchain/address/${address}/info`),
  getAddressBalance: (address) => api.get(`/blockchain/address/${address}/balance`),
  getAddressHistory: (address, params) => api.get(`/blockchain/address/${address}/history`, { params }),
  getAddressUTXOs: (address) => api.get(`/blockchain/address/${address}/utxos`),
  getTransaction: (txid) => api.get(`/blockchain/tx/${txid}`),
  getTransactionHex: (txid) => api.get(`/blockchain/tx/${txid}/hex`),
  getTransactionProof: (txid) => api.get(`/blockchain/tx/${txid}/proof`),
  getBlock: (blockHash) => api.get(`/blockchain/block/${blockHash}`),
  getBlockByHeight: (height) => api.get(`/blockchain/block/height/${height}`),
  getMempoolInfo: () => api.get('/blockchain/mempool/info'),
  getFeeQuotes: () => api.get('/blockchain/fees'),
  getExchangeRates: () => api.get('/blockchain/rates'),
  getHealth: () => api.get('/blockchain/health'),
}

// Admin API
export const adminAPI = {
  getStats: () => api.get('/admin/stats'),
  getWebSocketStats: () => api.get('/admin/websocket/stats'),
  broadcastMessage: (data) => api.post('/admin/websocket/broadcast', data),
  disconnectUser: (userId, data) => api.post(`/admin/websocket/disconnect/${userId}`, data),
  getHealth: () => api.get('/admin/health'),
  getLogs: (params) => api.get('/admin/logs', { params }),
  clearCache: (data) => api.post('/admin/cache/clear', data),
  setMaintenance: (data) => api.post('/admin/maintenance', data),
}

// UTXO Pool API
export const utxoPoolAPI = {
  getStats: () => api.get('/utxo-pool/stats'),
  syncWallet: (walletId) => api.post(`/utxo-pool/sync/wallet/${walletId}`),
  syncAll: () => api.post('/utxo-pool/sync/all'),
  getSyncStatus: () => api.get('/utxo-pool/sync/status'),
  triggerSync: () => api.post('/utxo-pool/sync/trigger'),
  recalculateStats: () => api.post('/utxo-pool/stats/recalculate'),
  getAvailable: (params) => api.get('/utxo-pool/available', { params }),
  reserve: (data) => api.post('/utxo-pool/reserve', data),
  release: (data) => api.post('/utxo-pool/release', data),
  remove: (data) => api.post('/utxo-pool/remove', data),
}

export default api
