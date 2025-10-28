import { useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import { useAuthStore } from '../stores/authStore'
import toast from 'react-hot-toast'

export const useWebSocket = (enabled = true) => {
  const [isConnected, setIsConnected] = useState(false)
  const [connectionError, setConnectionError] = useState(null)
  const socketRef = useRef(null)
  const { accessToken, user } = useAuthStore()

  useEffect(() => {
    if (!enabled || !accessToken) {
      if (socketRef.current) {
        socketRef.current.disconnect()
        socketRef.current = null
        setIsConnected(false)
      }
      return
    }

    // Create socket connection
    const socket = io('/', {
      auth: {
        token: accessToken
      },
      transports: ['websocket', 'polling'],
      timeout: 20000,
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      maxReconnectionAttempts: 5
    })

    socketRef.current = socket

    // Connection event handlers
    socket.on('connect', () => {
      console.log('WebSocket connected')
      setIsConnected(true)
      setConnectionError(null)
    })

    socket.on('disconnect', (reason) => {
      console.log('WebSocket disconnected:', reason)
      setIsConnected(false)
      
      if (reason === 'io server disconnect') {
        // Server disconnected the client, try to reconnect
        socket.connect()
      }
    })

    socket.on('connect_error', (error) => {
      console.error('WebSocket connection error:', error)
      setConnectionError(error.message)
      setIsConnected(false)
    })

    socket.on('error', (error) => {
      console.error('WebSocket error:', error)
      toast.error('Connection error occurred')
    })

    // Welcome message
    socket.on('connected', (data) => {
      console.log('WebSocket welcome:', data)
    })

    // System messages
    socket.on('system:message', (data) => {
      const { message, level } = data
      
      switch (level) {
        case 'info':
          toast.success(message)
          break
        case 'warning':
          toast(message, { icon: '⚠️' })
          break
        case 'error':
          toast.error(message)
          break
        default:
          toast(message)
      }
    })

    // Force disconnect
    socket.on('force_disconnect', (data) => {
      toast.error(data.reason || 'You have been disconnected')
      socket.disconnect()
    })

    // Cleanup on unmount
    return () => {
      if (socket) {
        socket.disconnect()
      }
    }
  }, [enabled, accessToken])

  // Utility functions
  const emit = (event, data) => {
    if (socketRef.current && isConnected) {
      socketRef.current.emit(event, data)
    }
  }

  const on = (event, handler) => {
    if (socketRef.current) {
      socketRef.current.on(event, handler)
      
      // Return cleanup function
      return () => {
        if (socketRef.current) {
          socketRef.current.off(event, handler)
        }
      }
    }
  }

  const off = (event, handler) => {
    if (socketRef.current) {
      socketRef.current.off(event, handler)
    }
  }

  // Subscription helpers
  const subscribeToWallet = (walletId) => {
    emit('subscribe:wallet', { walletId })
  }

  const unsubscribeFromWallet = (walletId) => {
    emit('unsubscribe:wallet', { walletId })
  }

  const subscribeToTransaction = (txid) => {
    emit('subscribe:transaction', { txid })
  }

  const subscribeToFeeDelegation = (requestId) => {
    emit('subscribe:fee_delegation', { requestId })
  }

  const subscribeToFanout = (requestId) => {
    emit('subscribe:fanout', { requestId })
  }

  const getStatus = () => {
    emit('status')
  }

  const ping = () => {
    emit('ping')
  }

  return {
    isConnected,
    connectionError,
    socket: socketRef.current,
    emit,
    on,
    off,
    subscribeToWallet,
    unsubscribeFromWallet,
    subscribeToTransaction,
    subscribeToFeeDelegation,
    subscribeToFanout,
    getStatus,
    ping
  }
}

// Hook for wallet-specific WebSocket events
export const useWalletWebSocket = (walletId) => {
  const [walletData, setWalletData] = useState(null)
  const [transactions, setTransactions] = useState([])
  const [balance, setBalance] = useState(null)
  const { on, subscribeToWallet, unsubscribeFromWallet, isConnected } = useWebSocket()

  useEffect(() => {
    if (!walletId || !isConnected) return

    // Subscribe to wallet updates
    subscribeToWallet(walletId)

    // Set up event listeners
    const cleanupBalance = on('wallet:balance_update', (data) => {
      if (data.walletId === walletId) {
        setBalance(data)
        toast.success(`Balance updated: ${data.balance} satoshis`)
      }
    })

    const cleanupTransaction = on('wallet:new_transaction', (data) => {
      if (data.walletId === walletId) {
        setTransactions(prev => [data, ...prev])
        const type = data.type === 'incoming' ? 'Received' : 'Sent'
        toast.success(`${type} ${data.amount} satoshis`)
      }
    })

    const cleanupAddress = on('wallet:new_address', (data) => {
      if (data.walletId === walletId) {
        toast.success('New address generated')
      }
    })

    // Cleanup on unmount
    return () => {
      unsubscribeFromWallet(walletId)
      if (cleanupBalance) cleanupBalance()
      if (cleanupTransaction) cleanupTransaction()
      if (cleanupAddress) cleanupAddress()
    }
  }, [walletId, isConnected])

  return {
    walletData,
    transactions,
    balance
  }
}

// Hook for fee delegation WebSocket events
export const useFeeDelegationWebSocket = (requestId) => {
  const [requestStatus, setRequestStatus] = useState(null)
  const { on, subscribeToFeeDelegation, isConnected } = useWebSocket()

  useEffect(() => {
    if (!requestId || !isConnected) return

    subscribeToFeeDelegation(requestId)

    const cleanup = on('fee_delegation:update', (data) => {
      if (data.requestId === requestId) {
        setRequestStatus(data)
        
        if (data.status === 'completed') {
          toast.success('Fee delegation completed successfully!')
        } else if (data.status === 'failed') {
          toast.error('Fee delegation failed')
        }
      }
    })

    return cleanup
  }, [requestId, isConnected])

  return { requestStatus }
}

// Hook for UTXO fanout WebSocket events
export const useFanoutWebSocket = (requestId) => {
  const [fanoutStatus, setFanoutStatus] = useState(null)
  const { on, subscribeToFanout, isConnected } = useWebSocket()

  useEffect(() => {
    if (!requestId || !isConnected) return

    subscribeToFanout(requestId)

    const cleanup = on('fanout:update', (data) => {
      if (data.requestId === requestId) {
        setFanoutStatus(data)
        
        if (data.status === 'completed') {
          toast.success(`UTXO fanout completed! ${data.successCount}/${data.totalTransactions} transactions successful`)
        } else if (data.status === 'partial') {
          toast(`UTXO fanout partially completed: ${data.successCount}/${data.totalTransactions} successful`, {
            icon: '⚠️'
          })
        } else if (data.status === 'failed') {
          toast.error('UTXO fanout failed')
        }
      }
    })

    return cleanup
  }, [requestId, isConnected])

  return { fanoutStatus }
}
