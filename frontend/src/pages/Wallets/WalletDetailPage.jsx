import React, { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from 'react-query'
import { 
  ArrowLeftIcon,
  WalletIcon,
  PlusIcon,
  ArrowPathIcon,
  DocumentDuplicateIcon,
  EyeIcon,
  EyeSlashIcon,
  QrCodeIcon
} from '@heroicons/react/24/outline'
import { walletAPI } from '../../services/api'
import { useWalletWebSocket } from '../../hooks/useWebSocket'
import LoadingSpinner from '../../components/UI/LoadingSpinner'
import toast from 'react-hot-toast'

const WalletDetailPage = () => {
  const { walletId } = useParams()
  const [showAddresses, setShowAddresses] = useState(true)
  const [showUTXOs, setShowUTXOs] = useState(false)
  const queryClient = useQueryClient()

  // Fetch wallet details
  const { data: walletResponse, isLoading: walletLoading, error } = useQuery(
    ['wallet', walletId],
    () => walletAPI.getWallet(walletId),
    { 
      enabled: !!walletId
    }
  )

  // Extract wallet data manually (axios wraps response in data)
  const wallet = walletResponse?.data?.data?.wallet || null
  
  console.log('WalletDetailPage debug:')
  console.log('- walletId:', walletId)
  console.log('- walletLoading:', walletLoading)
  console.log('- error:', error)
  console.log('- walletResponse:', walletResponse)
  console.log('- walletResponse.data:', walletResponse?.data)
  console.log('- wallet:', wallet)
  console.log('- wallet.balance:', wallet?.balance)
  console.log('- wallet.unconfirmedBalance:', wallet?.unconfirmedBalance)

  // Fetch wallet UTXOs
  const { data: utxosResponse, isLoading: utxosLoading } = useQuery(
    ['wallet-utxos', walletId],
    () => walletAPI.getUTXOs(walletId),
    { 
      enabled: !!walletId && showUTXOs
    }
  )

  // Extract UTXOs data manually (axios wraps response in data)
  const utxos = utxosResponse?.data?.data?.utxos || []

  // Fetch wallet stats
  const { data: stats } = useQuery(
    ['wallet-stats', walletId],
    () => walletAPI.getStats(walletId),
    { 
      select: data => data.data.stats,
      enabled: !!walletId
    }
  )

  // WebSocket for real-time updates
  const { balance: liveBalance, transactions: liveTransactions } = useWalletWebSocket(walletId)

  // Generate address mutation
  const generateAddressMutation = useMutation(
    (data) => walletAPI.generateAddress(walletId, data),
    {
      onSuccess: () => {
        queryClient.invalidateQueries(['wallet', walletId])
        toast.success('New address generated successfully')
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to generate address')
      }
    }
  )

  // Update balance mutation
  const updateBalanceMutation = useMutation(
    () => walletAPI.updateBalance(walletId),
    {
      onSuccess: () => {
        queryClient.invalidateQueries(['wallet', walletId])
        toast.success('Balance updated successfully')
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to update balance')
      }
    }
  )

  const copyToClipboard = (text, label = 'Text') => {
    navigator.clipboard.writeText(text)
    toast.success(`${label} copied to clipboard`)
  }

  const handleGenerateAddress = (isChange = false) => {
    generateAddressMutation.mutate({ isChange })
  }

  const handleUpdateBalance = () => {
    updateBalanceMutation.mutate()
  }

  if (walletLoading || !wallet) {
    return (
      <div className="flex justify-center items-center h-64">
        <LoadingSpinner size="lg" text="Loading wallet..." />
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
          Failed to load wallet
        </h3>
        <p className="text-secondary-500 mb-4">
          {error.response?.data?.error || 'Wallet not found'}
        </p>
        <Link to="/wallets" className="btn-primary">
          Back to Wallets
        </Link>
      </div>
    )
  }

  const currentBalance = liveBalance?.balance ?? wallet.balance
  const currentUnconfirmedBalance = liveBalance?.unconfirmedBalance ?? wallet.unconfirmedBalance

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <Link
            to="/wallets"
            className="p-2 text-secondary-400 hover:text-secondary-600 transition-colors"
          >
            <ArrowLeftIcon className="h-5 w-5" />
          </Link>
          <div className="flex items-center space-x-3">
            <div className="h-12 w-12 bg-primary-100 rounded-fusion flex items-center justify-center">
              <WalletIcon className="h-6 w-6 text-primary-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-secondary-900">
                {wallet.name}
              </h1>
              <p className="text-secondary-600">
                {wallet.type} Wallet • Created {new Date(wallet.createdAt).toLocaleDateString()}
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={handleUpdateBalance}
            disabled={updateBalanceMutation.isLoading}
            className="btn-outline"
          >
            <ArrowPathIcon className={`h-4 w-4 mr-2 ${updateBalanceMutation.isLoading ? 'animate-spin' : ''}`} />
            Update Balance
          </button>
          <button
            onClick={() => handleGenerateAddress(false)}
            disabled={generateAddressMutation.isLoading}
            className="btn-primary"
          >
            <PlusIcon className="h-4 w-4 mr-2" />
            Generate Address
          </button>
        </div>
      </div>

      {/* Balance Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="card">
          <div className="card-body">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-secondary-600">
                  Confirmed Balance
                  {liveBalance && (
                    <span className="ml-2 text-xs text-success-600">Live</span>
                  )}
                </p>
                <p className="text-2xl font-bold text-secondary-900">
                  {((currentBalance || 0) / 100000000).toFixed(8)} BSV
                </p>
                <p className="text-sm text-secondary-500">
                  {(currentBalance || 0).toLocaleString()} satoshis
                </p>
              </div>
              <div className="p-3 bg-success-100 rounded-fusion">
                <WalletIcon className="h-6 w-6 text-success-600" />
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-body">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-secondary-600">
                  Unconfirmed Balance
                </p>
                <p className="text-2xl font-bold text-secondary-900">
                  {((currentUnconfirmedBalance || 0) / 100000000).toFixed(8)} BSV
                </p>
                <p className="text-sm text-secondary-500">
                  {(currentUnconfirmedBalance || 0).toLocaleString()} satoshis
                </p>
              </div>
              <div className="p-3 bg-warning-100 rounded-fusion">
                <WalletIcon className="h-6 w-6 text-warning-600" />
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-body">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-secondary-600">
                  Total Addresses
                </p>
                <p className="text-2xl font-bold text-secondary-900">
                  {wallet.addresses?.length || 0}
                </p>
                <p className="text-sm text-secondary-500">
                  {stats?.usedAddresses || 0} used
                </p>
              </div>
              <div className="p-3 bg-primary-100 rounded-fusion">
                <QrCodeIcon className="h-6 w-6 text-primary-600" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-secondary-200">
        <nav className="-mb-px flex space-x-8">
          <button
            onClick={() => {
              setShowAddresses(true)
              setShowUTXOs(false)
            }}
            className={`py-2 px-1 border-b-2 font-medium text-sm ${
              showAddresses
                ? 'border-primary-500 text-primary-600'
                : 'border-transparent text-secondary-500 hover:text-secondary-700 hover:border-secondary-300'
            }`}
          >
            Addresses ({wallet.addresses?.length || 0})
          </button>
          <button
            onClick={() => {
              setShowAddresses(false)
              setShowUTXOs(true)
            }}
            className={`py-2 px-1 border-b-2 font-medium text-sm ${
              showUTXOs
                ? 'border-primary-500 text-primary-600'
                : 'border-transparent text-secondary-500 hover:text-secondary-700 hover:border-secondary-300'
            }`}
          >
            UTXOs
          </button>
        </nav>
      </div>

      {/* Content */}
      {showAddresses && (
        <AddressesTab 
          addresses={wallet.addresses || []} 
          onCopy={copyToClipboard}
          onGenerateAddress={handleGenerateAddress}
          isGenerating={generateAddressMutation.isLoading}
        />
      )}

      {showUTXOs && (
        <UTXOsTab 
          utxos={utxos || []} 
          isLoading={utxosLoading}
          onCopy={copyToClipboard}
        />
      )}
    </div>
  )
}

const AddressesTab = ({ addresses, onCopy, onGenerateAddress, isGenerating }) => {
  return (
    <div className="card">
      <div className="card-header flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-secondary-900">
            Addresses
          </h2>
          <p className="text-sm text-secondary-600">
            Generated addresses for this wallet
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <button
            onClick={() => onGenerateAddress(true)}
            disabled={isGenerating}
            className="btn-outline btn-sm"
          >
            Generate Change Address
          </button>
          <button
            onClick={() => onGenerateAddress(false)}
            disabled={isGenerating}
            className="btn-primary btn-sm"
          >
            <PlusIcon className="h-4 w-4 mr-2" />
            Generate Address
          </button>
        </div>
      </div>
      <div className="card-body">
        {addresses.length > 0 ? (
          <div className="space-y-4">
            {addresses.map((address, index) => (
              <div key={index} className="flex items-center justify-between p-4 bg-secondary-50 rounded-fusion">
                <div className="flex-1">
                  <div className="flex items-center space-x-2">
                    <p className="font-mono text-sm text-secondary-900">
                      {address.address}
                    </p>
                    <span className={`badge ${address.isChange ? 'badge-warning' : 'badge-primary'}`}>
                      {address.isChange ? 'Change' : 'Receive'}
                    </span>
                  </div>
                  <p className="text-xs text-secondary-500 mt-1">
                    Path: {address.path} • Index: {address.index || index}
                  </p>
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => onCopy(address.address, 'Address')}
                    className="p-2 text-secondary-400 hover:text-secondary-600 transition-colors"
                    title="Copy Address"
                  >
                    <DocumentDuplicateIcon className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-8">
            <QrCodeIcon className="mx-auto h-12 w-12 text-secondary-400" />
            <h3 className="mt-2 text-sm font-medium text-secondary-900">
              No addresses generated yet
            </h3>
            <p className="mt-1 text-sm text-secondary-500">
              Generate your first address to start receiving BSV.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

const UTXOsTab = ({ utxos, isLoading, onCopy }) => {
  if (isLoading) {
    return (
      <div className="card">
        <div className="card-body">
          <div className="flex justify-center py-8">
            <LoadingSpinner text="Loading UTXOs..." />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="card">
      <div className="card-header">
        <h2 className="text-lg font-semibold text-secondary-900">
          Unspent Transaction Outputs (UTXOs)
        </h2>
        <p className="text-sm text-secondary-600">
          Available UTXOs for spending
        </p>
      </div>
      <div className="card-body">
        {utxos.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="table">
              <thead className="table-header">
                <tr>
                  <th className="table-header-cell">Transaction ID</th>
                  <th className="table-header-cell">Output Index</th>
                  <th className="table-header-cell">Amount</th>
                  <th className="table-header-cell">Address</th>
                  <th className="table-header-cell">Actions</th>
                </tr>
              </thead>
              <tbody className="table-body">
                {utxos.map((utxo, index) => (
                  <tr key={`${utxo.tx_hash}-${utxo.tx_pos}`} className="table-row">
                    <td className="table-cell">
                      <span className="font-mono text-sm">
                        {utxo.tx_hash.substring(0, 16)}...
                      </span>
                    </td>
                    <td className="table-cell">
                      {utxo.tx_pos}
                    </td>
                    <td className="table-cell">
                      <div>
                        <p className="font-medium">
                          {(utxo.value / 100000000).toFixed(8)} BSV
                        </p>
                        <p className="text-xs text-secondary-500">
                          {utxo.value.toLocaleString()} sats
                        </p>
                      </div>
                    </td>
                    <td className="table-cell">
                      <span className="font-mono text-sm">
                        {utxo.address?.substring(0, 16)}...
                      </span>
                    </td>
                    <td className="table-cell">
                      <button
                        onClick={() => onCopy(utxo.tx_hash, 'Transaction ID')}
                        className="p-1 text-secondary-400 hover:text-secondary-600 transition-colors"
                        title="Copy Transaction ID"
                      >
                        <DocumentDuplicateIcon className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-8">
            <WalletIcon className="mx-auto h-12 w-12 text-secondary-400" />
            <h3 className="mt-2 text-sm font-medium text-secondary-900">
              No UTXOs found
            </h3>
            <p className="mt-1 text-sm text-secondary-500">
              This wallet has no unspent transaction outputs.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

export default WalletDetailPage
