import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from 'react-query'
import { 
  CubeIcon, 
  ArrowPathIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ClockIcon,
  BanknotesIcon,
  ServerStackIcon
} from '@heroicons/react/24/outline'
import { utxoPoolAPI } from '../../services/api'
import LoadingSpinner from '../../components/UI/LoadingSpinner'
import toast from 'react-hot-toast'
import { formatDistanceToNow } from 'date-fns'

const UTXOPoolPage = () => {
  const [activeTab, setActiveTab] = useState('overview')
  const queryClient = useQueryClient()

  // Fetch pool statistics
  const { data: poolStats, isLoading: statsLoading } = useQuery(
    'utxo-pool-stats',
    utxoPoolAPI.getStats,
    {
      select: data => data.data.data.stats,
      refetchInterval: 30000 // Refresh every 30 seconds
    }
  )

  // Fetch sync status
  const { data: syncStatus, isLoading: syncLoading } = useQuery(
    'utxo-sync-status',
    utxoPoolAPI.getSyncStatus,
    {
      select: data => data.data,
      refetchInterval: 10000 // Refresh every 10 seconds
    }
  )

  // Trigger manual sync mutation
  const triggerSyncMutation = useMutation(
    utxoPoolAPI.triggerSync,
    {
      onSuccess: () => {
        toast.success('UTXO sync started')
        queryClient.invalidateQueries('utxo-sync-status')
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to start sync')
      }
    }
  )

  // Sync all wallets mutation
  const syncAllMutation = useMutation(
    utxoPoolAPI.syncAll,
    {
      onSuccess: () => {
        toast.success('All wallets synced successfully')
        queryClient.invalidateQueries(['utxo-pool-stats', 'utxo-sync-status'])
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to sync wallets')
      }
    }
  )

  // Recalculate stats mutation
  const recalculateStatsMutation = useMutation(
    utxoPoolAPI.recalculateStats,
    {
      onSuccess: (response) => {
        toast.success('Pool statistics recalculated')
        queryClient.invalidateQueries('utxo-pool-stats')
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to recalculate stats')
      }
    }
  )

  const formatSatoshis = (satoshis) => {
    if (!satoshis) return '0.00000000'
    return (satoshis / 100000000).toFixed(8)
  }

  const formatNumber = (num) => {
    if (!num) return '0'
    return num.toLocaleString()
  }

  const isLoading = statsLoading || syncLoading

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <LoadingSpinner size="lg" text="Loading UTXO pool data..." />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-secondary-900">UTXO Pool</h1>
          <p className="text-secondary-600">
            Manage and monitor the centralized UTXO pool for fee delegation
          </p>
        </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={() => recalculateStatsMutation.mutate()}
            disabled={recalculateStatsMutation.isLoading}
            className="btn-outline"
          >
            <ArrowPathIcon className={`h-5 w-5 mr-2 ${recalculateStatsMutation.isLoading ? 'animate-spin' : ''}`} />
            Recalculate Stats
          </button>
          <button
            onClick={() => syncAllMutation.mutate()}
            disabled={syncAllMutation.isLoading}
            className="btn-outline"
          >
            <ArrowPathIcon className={`h-5 w-5 mr-2 ${syncAllMutation.isLoading ? 'animate-spin' : ''}`} />
            Sync All Wallets
          </button>
          <button
            onClick={() => triggerSyncMutation.mutate()}
            disabled={triggerSyncMutation.isLoading || syncStatus?.isRunning}
            className="btn-primary"
          >
            <ArrowPathIcon className={`h-5 w-5 mr-2 ${syncStatus?.isRunning ? 'animate-spin' : ''}`} />
            {syncStatus?.isRunning ? 'Syncing...' : 'Manual Sync'}
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="card">
          <div className="card-body">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-secondary-600">Total UTXOs</p>
                <p className="text-2xl font-bold text-secondary-900">
                  {formatNumber(poolStats?.totalUTXOs || 0)}
                </p>
              </div>
              <div className="p-3 bg-primary-100 rounded-fusion">
                <CubeIcon className="h-6 w-6 text-primary-600" />
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-body">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-secondary-600">Total Value</p>
                <p className="text-2xl font-bold text-secondary-900">
                  {formatSatoshis(poolStats?.totalAmount || 0)}
                </p>
                <p className="text-xs text-secondary-500">BSV</p>
              </div>
              <div className="p-3 bg-accent-100 rounded-fusion">
                <BanknotesIcon className="h-6 w-6 text-accent-600" />
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-body">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-secondary-600">Available</p>
                <p className="text-2xl font-bold text-success-600">
                  {formatNumber(poolStats?.availableUTXOs || 0)}
                </p>
                <p className="text-xs text-secondary-500">Ready to use</p>
              </div>
              <div className="p-3 bg-success-100 rounded-fusion">
                <CheckCircleIcon className="h-6 w-6 text-success-600" />
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-body">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-secondary-600">Reserved</p>
                <p className="text-2xl font-bold text-warning-600">
                  {formatNumber(poolStats?.reservedUTXOs || 0)}
                </p>
                <p className="text-xs text-secondary-500">In use</p>
              </div>
              <div className="p-3 bg-warning-100 rounded-fusion">
                <ClockIcon className="h-6 w-6 text-warning-600" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sync Status */}
      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-semibold text-secondary-900">Sync Status</h3>
        </div>
        <div className="card-body">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <p className="text-sm font-medium text-secondary-600 mb-2">Current Status</p>
              <div className="flex items-center space-x-2">
                {syncStatus?.isRunning ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary-600"></div>
                    <span className="text-primary-600 font-medium">Syncing...</span>
                  </>
                ) : (
                  <>
                    <CheckCircleIcon className="h-5 w-5 text-success-600" />
                    <span className="text-success-600 font-medium">Idle</span>
                  </>
                )}
              </div>
            </div>

            <div>
              <p className="text-sm font-medium text-secondary-600 mb-2">Last Sync</p>
              {syncStatus?.lastRun ? (
                <div>
                  <p className="text-secondary-900">
                    {formatDistanceToNow(new Date(syncStatus.lastRun.timestamp), { addSuffix: true })}
                  </p>
                  <p className="text-xs text-secondary-500">
                    Duration: {syncStatus.lastRun.duration}ms
                  </p>
                </div>
              ) : (
                <p className="text-secondary-500">Never</p>
              )}
            </div>

            <div>
              <p className="text-sm font-medium text-secondary-600 mb-2">Next Scheduled</p>
              {syncStatus?.nextRun ? (
                <p className="text-secondary-900">
                  {formatDistanceToNow(new Date(syncStatus.nextRun), { addSuffix: true })}
                </p>
              ) : (
                <p className="text-secondary-500">Not scheduled</p>
              )}
            </div>
          </div>

          {syncStatus?.lastRun?.results && (
            <div className="mt-6 pt-6 border-t border-secondary-200">
              <p className="text-sm font-medium text-secondary-600 mb-3">Last Sync Results</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div>
                  <span className="text-secondary-500">Synced:</span>
                  <span className="ml-2 font-medium text-secondary-900">
                    {syncStatus.lastRun.results.synced || 0} wallets
                  </span>
                </div>
                <div>
                  <span className="text-secondary-500">Failed:</span>
                  <span className="ml-2 font-medium text-error-600">
                    {syncStatus.lastRun.results.failed || 0}
                  </span>
                </div>
                <div>
                  <span className="text-secondary-500">Total UTXOs:</span>
                  <span className="ml-2 font-medium text-secondary-900">
                    {formatNumber(syncStatus.lastRun.results.totalUTXOs || 0)}
                  </span>
                </div>
                <div>
                  <span className="text-secondary-500">Total Value:</span>
                  <span className="ml-2 font-medium text-secondary-900">
                    {formatSatoshis(syncStatus.lastRun.results.totalAmount || 0)} BSV
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="card">
        <div className="border-b border-secondary-200">
          <nav className="-mb-px flex space-x-8 px-6">
            <button
              onClick={() => setActiveTab('overview')}
              className={`py-4 px-1 border-b-2 font-medium text-sm ${
                activeTab === 'overview'
                  ? 'border-primary-500 text-primary-600'
                  : 'border-transparent text-secondary-500 hover:text-secondary-700 hover:border-secondary-300'
              }`}
            >
              Overview
            </button>
            <button
              onClick={() => setActiveTab('usage')}
              className={`py-4 px-1 border-b-2 font-medium text-sm ${
                activeTab === 'usage'
                  ? 'border-primary-500 text-primary-600'
                  : 'border-transparent text-secondary-500 hover:text-secondary-700 hover:border-secondary-300'
              }`}
            >
              Usage Statistics
            </button>
          </nav>
        </div>

        <div className="card-body">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div>
                <h4 className="text-lg font-semibold text-secondary-900 mb-3">About UTXO Pool</h4>
                <p className="text-secondary-600">
                  The UTXO Pool is a centralized collection of all UTXOs from your wallets, 
                  automatically managed and synchronized. It enables efficient fee delegation 
                  by maintaining a ready pool of UTXOs that can be used to pay transaction fees.
                </p>
              </div>

              <div>
                <h4 className="text-lg font-semibold text-secondary-900 mb-3">Key Features</h4>
                <ul className="space-y-2">
                  <li className="flex items-start">
                    <CheckCircleIcon className="h-5 w-5 text-success-500 mr-2 mt-0.5 flex-shrink-0" />
                    <span className="text-secondary-600">
                      Automatic synchronization of UTXOs from all wallets
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircleIcon className="h-5 w-5 text-success-500 mr-2 mt-0.5 flex-shrink-0" />
                    <span className="text-secondary-600">
                      Real-time updates when transactions occur
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircleIcon className="h-5 w-5 text-success-500 mr-2 mt-0.5 flex-shrink-0" />
                    <span className="text-secondary-600">
                      Efficient UTXO selection for fee payments
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircleIcon className="h-5 w-5 text-success-500 mr-2 mt-0.5 flex-shrink-0" />
                    <span className="text-secondary-600">
                      Background job runs every 5 minutes to ensure accuracy
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          )}

          {activeTab === 'usage' && (
            <div className="space-y-6">
              <div className="text-center py-12">
                <ServerStackIcon className="mx-auto h-12 w-12 text-secondary-400" />
                <h3 className="mt-2 text-sm font-medium text-secondary-900">
                  Usage Statistics Coming Soon
                </h3>
                <p className="mt-1 text-sm text-secondary-500">
                  Detailed analytics about UTXO pool usage will be available here.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default UTXOPoolPage
