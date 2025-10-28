import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from 'react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { 
  PlusIcon, 
  WalletIcon, 
  EyeIcon,
  ArrowPathIcon,
  TrashIcon,
  DocumentDuplicateIcon
} from '@heroicons/react/24/outline'
import { walletAPI } from '../../services/api'
import { useWalletWebSocket } from '../../hooks/useWebSocket'
import { useAuthStore } from '../../stores/authStore'
import LoadingSpinner from '../../components/UI/LoadingSpinner'
import CreateWalletModal from '../../components/Wallets/CreateWalletModal'
import ImportWalletModal from '../../components/Wallets/ImportWalletModal'
import WalletCard from '../../components/Wallets/WalletCard'
import EmptyState from '../../components/Wallets/EmptyState'
import toast from 'react-hot-toast'

const WalletsPage = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const [createModalOpen, setCreateModalOpen] = useState(searchParams.get('action') === 'create')
  const [importModalOpen, setImportModalOpen] = useState(false)
  const queryClient = useQueryClient()
  const { isAuthenticated, accessToken, user } = useAuthStore()

  // Fetch wallets
  const { data: walletsResponse, isLoading, error } = useQuery(
    'wallets',
    walletAPI.getWallets,
    { 
      enabled: isAuthenticated && !!accessToken, // Only run when authenticated
      refetchInterval: 30000, // Refetch every 30 seconds
      staleTime: 0, // Consider data stale immediately
      cacheTime: 0, // Don't cache data
      refetchOnWindowFocus: true, // Refetch when window gains focus
      refetchOnMount: true // Always refetch on mount
    }
  )

  // Simple data extraction - no complex processing
  const wallets = walletsResponse?.data?.data?.wallets || []
  
  console.log('Simple check:')
  console.log('- walletsResponse:', !!walletsResponse)
  console.log('- walletsResponse.data:', !!walletsResponse?.data)
  console.log('- wallets array:', wallets)
  console.log('- wallets length:', wallets.length)

  // Update balance mutation
  const updateBalanceMutation = useMutation(
    walletAPI.updateBalance,
    {
      onSuccess: () => {
        queryClient.invalidateQueries('wallets')
        toast.success('Balance updated successfully')
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to update balance')
      }
    }
  )

  // Delete wallet mutation
  const deleteWalletMutation = useMutation(
    walletAPI.deleteWallet,
    {
      onSuccess: () => {
        queryClient.invalidateQueries('wallets')
        toast.success('Wallet deleted successfully')
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to delete wallet')
      }
    }
  )

  const handleUpdateBalance = (walletId) => {
    updateBalanceMutation.mutate(walletId)
  }

  const handleDeleteWallet = (walletId, walletName) => {
    if (window.confirm(`Are you sure you want to delete "${walletName}"? This action cannot be undone.`)) {
      deleteWalletMutation.mutate(walletId)
    }
  }

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text)
    toast.success('Copied to clipboard')
  }



  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <LoadingSpinner size="lg" text="Loading wallets..." />
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <div className="text-error-500 mb-4">
          <WalletIcon className="mx-auto h-12 w-12" />
        </div>
        <h3 className="text-lg font-medium text-secondary-900 mb-2">
          Failed to load wallets
        </h3>
        <p className="text-secondary-500 mb-4">
          {error.response?.data?.error || 'An error occurred while loading wallets'}
        </p>
        <button
          onClick={() => queryClient.invalidateQueries('wallets')}
          className="btn-primary"
        >
          Try Again
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-secondary-900">Wallets</h1>
          <p className="text-secondary-600">
            Manage your HD wallets and addresses
          </p>
        </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={() => setImportModalOpen(true)}
            className="btn-outline"
          >
            Import Wallet
          </button>
          <button
            onClick={() => setCreateModalOpen(true)}
            className="btn-primary"
          >
            <PlusIcon className="h-5 w-5 mr-2" />
            Create Wallet
          </button>
        </div>
      </div>

      {/* Wallets Grid */}
      {Array.isArray(wallets) && wallets.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {wallets.map((wallet) => (
            <WalletCard
              key={wallet.id}
              wallet={wallet}
              onUpdateBalance={handleUpdateBalance}
              onDelete={handleDeleteWallet}
              onCopy={copyToClipboard}
              isUpdatingBalance={updateBalanceMutation.isLoading}
            />
          ))}
        </div>
      ) : (
        <EmptyState 
          onCreateWallet={() => setCreateModalOpen(true)}
          onImportWallet={() => setImportModalOpen(true)}
        />
      )}

      {/* Modals */}
      <CreateWalletModal
        isOpen={createModalOpen}
        onClose={() => {
          setCreateModalOpen(false)
          setSearchParams({})
        }}
        onSuccess={() => {
          queryClient.invalidateQueries('wallets')
          setCreateModalOpen(false)
          setSearchParams({})
        }}
      />

      <ImportWalletModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onSuccess={() => {
          queryClient.invalidateQueries('wallets')
          setImportModalOpen(false)
        }}
      />
    </div>
  )
}

export default WalletsPage
