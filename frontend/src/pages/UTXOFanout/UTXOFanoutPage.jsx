import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from 'react-query'
import { 
  PlusIcon, 
  ArrowsRightLeftIcon,
  ClockIcon,
  CheckCircleIcon,
  XCircleIcon,
  ExclamationTriangleIcon,
  PlayIcon
} from '@heroicons/react/24/outline'
import { utxoFanoutAPI, walletAPI } from '../../services/api'
import { useFanoutWebSocket } from '../../hooks/useWebSocket'
import LoadingSpinner from '../../components/UI/LoadingSpinner'
import CreateFanoutModal from '../../components/UTXOFanout/CreateFanoutModal'
import FanoutDetailModal from '../../components/UTXOFanout/FanoutDetailModal'
import toast from 'react-hot-toast'

const UTXOFanoutPage = () => {
  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [selectedRequest, setSelectedRequest] = useState(null)
  const [filter, setFilter] = useState('all')
  const queryClient = useQueryClient()

  // Fetch fanout requests
  const { data: requests, isLoading, error } = useQuery(
    ['utxo-fanout-requests', filter],
    () => utxoFanoutAPI.getRequests({ 
      limit: 50,
      status: filter !== 'all' ? filter : undefined 
    }),
    { 
      select: data => {console.log("data : ", data);return data.data.data.requests;},
      refetchInterval: 30000
    }
  )

  console.log("requests : ", requests);

  // Fetch wallets for dropdown
  const { data: wallets } = useQuery(
    'wallets',
    walletAPI.getWallets,
    { select: data => data.data?.data?.wallets || [] }
  )

  // Fetch fanout patterns
  const { data: patterns } = useQuery(
    'fanout-patterns',
    utxoFanoutAPI.getFanoutPatterns,
    { select: data => data.data.data.patterns }
  )

  // Execute request mutation
  const executeRequestMutation = useMutation(
    utxoFanoutAPI.executeRequest,
    {
      onSuccess: () => {
        queryClient.invalidateQueries('utxo-fanout-requests')
        toast.success('Fanout execution started')
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to execute fanout')
      }
    }
  )

  // Cancel request mutation
  const cancelRequestMutation = useMutation(
    utxoFanoutAPI.cancelRequest,
    {
      onSuccess: () => {
        queryClient.invalidateQueries('utxo-fanout-requests')
        toast.success('Request cancelled successfully')
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to cancel request')
      }
    }
  )

  const handleViewDetails = (request) => {
    setSelectedRequest(request)
    setDetailModalOpen(true)
  }

  const handleExecuteRequest = (requestId) => {
    if (window.confirm('Are you sure you want to execute this fanout? This action cannot be undone.')) {
      executeRequestMutation.mutate(requestId)
    }
  }

  const handleCancelRequest = (requestId) => {
    if (window.confirm('Are you sure you want to cancel this request?')) {
      cancelRequestMutation.mutate(requestId)
    }
  }

  const getStatusIcon = (status) => {
    switch (status) {
      case 'completed':
        return <CheckCircleIcon className="h-5 w-5 text-success-500" />
      case 'partial':
        return <ExclamationTriangleIcon className="h-5 w-5 text-warning-500" />
      case 'failed':
      case 'expired':
        return <XCircleIcon className="h-5 w-5 text-error-500" />
      case 'processing':
        return <LoadingSpinner size="sm" />
      case 'cancelled':
        return <XCircleIcon className="h-5 w-5 text-secondary-500" />
      default:
        return <ClockIcon className="h-5 w-5 text-warning-500" />
    }
  }

  const getStatusBadge = (status) => {
    const badges = {
      pending: 'badge-warning',
      processing: 'badge-primary',
      completed: 'badge-success',
      partial: 'badge-warning',
      failed: 'badge-error',
      cancelled: 'badge-secondary',
      expired: 'badge-error'
    }
    return badges[status] || 'badge-secondary'
  }

  const filteredRequests = requests?.filter(request => {
    if (filter === 'all') return true
    return request.status === filter
  })

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <LoadingSpinner size="lg" text="Loading UTXO fanout requests..." />
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <div className="text-error-500 mb-4">
          <ArrowsRightLeftIcon className="mx-auto h-12 w-12" />
        </div>
        <h3 className="text-lg font-medium text-secondary-900 mb-2">
          Failed to load requests
        </h3>
        <p className="text-secondary-500 mb-4">
          {error.response?.data?.error || 'An error occurred while loading requests'}
        </p>
        <button
          onClick={() => queryClient.invalidateQueries('utxo-fanout-requests')}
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
          <h1 className="text-2xl font-bold text-secondary-900">UTXO Fanout</h1>
          <p className="text-secondary-600">
            Create and distribute multiple UTXOs from existing ones
          </p>
        </div>
        <button
          onClick={() => setCreateModalOpen(true)}
          className="btn-primary"
          disabled={!wallets || wallets.length === 0}
        >
          <PlusIcon className="h-5 w-5 mr-2" />
          Create Fanout
        </button>
      </div>

      {/* Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="card">
          <div className="card-body">
            <div className="flex items-center space-x-3">
              <div className="p-3 bg-primary-100 rounded-fusion">
                <ArrowsRightLeftIcon className="h-6 w-6 text-primary-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-secondary-900">Equal Distribution</h3>
                <p className="text-sm text-secondary-600">Split amount equally across outputs</p>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-body">
            <div className="flex items-center space-x-3">
              <div className="p-3 bg-accent-100 rounded-fusion">
                <ArrowsRightLeftIcon className="h-6 w-6 text-accent-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-secondary-900">Custom Amounts</h3>
                <p className="text-sm text-secondary-600">Specify exact amounts for each output</p>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-body">
            <div className="flex items-center space-x-3">
              <div className="p-3 bg-warning-100 rounded-fusion">
                <ArrowsRightLeftIcon className="h-6 w-6 text-warning-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-secondary-900">Random Distribution</h3>
                <p className="text-sm text-secondary-600">Randomly distribute total amount</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center space-x-4">
        <span className="text-sm font-medium text-secondary-700">Filter by status:</span>
        {['all', 'pending', 'processing', 'completed', 'partial', 'failed', 'cancelled'].map((status) => (
          <button
            key={status}
            onClick={() => setFilter(status)}
            className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
              filter === status
                ? 'bg-primary-100 text-primary-700'
                : 'text-secondary-600 hover:text-secondary-900 hover:bg-secondary-100'
            }`}
          >
            {status.charAt(0).toUpperCase() + status.slice(1)}
          </button>
        ))}
      </div>

      {/* Requests List */}
      {filteredRequests && filteredRequests.length > 0 ? (
        <div className="space-y-4">
          {filteredRequests.map((request) => (
            <RequestCard
              key={request.id}
              request={request}
              onViewDetails={handleViewDetails}
              onExecute={handleExecuteRequest}
              onCancel={handleCancelRequest}
              isExecuting={executeRequestMutation.isLoading}
              isCancelling={cancelRequestMutation.isLoading}
              getStatusIcon={getStatusIcon}
              getStatusBadge={getStatusBadge}
            />
          ))}
        </div>
      ) : (
        <EmptyState 
          filter={filter}
          onCreateFanout={() => setCreateModalOpen(true)}
          hasWallets={wallets && wallets.length > 0}
        />
      )}

      {/* Modals */}
      <CreateFanoutModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSuccess={() => {
          queryClient.invalidateQueries('utxo-fanout-requests')
          setCreateModalOpen(false)
        }}
        wallets={wallets || []}
        patterns={patterns || []}
      />

      <FanoutDetailModal
        isOpen={detailModalOpen}
        onClose={() => {
          setDetailModalOpen(false)
          setSelectedRequest(null)
        }}
        request={selectedRequest}
        onExecute={handleExecuteRequest}
        onCancel={handleCancelRequest}
        isExecuting={executeRequestMutation.isLoading}
        isCancelling={cancelRequestMutation.isLoading}
      />
    </div>
  )
}

const RequestCard = ({ 
  request, 
  onViewDetails, 
  onExecute,
  onCancel, 
  isExecuting,
  isCancelling, 
  getStatusIcon, 
  getStatusBadge 
}) => {
  const { fanoutStatus } = useFanoutWebSocket(request.id)
  const currentStatus = fanoutStatus?.status || request.status

  return (
    <div className="card card-hover">
      <div className="card-body">
        <div className="flex items-start justify-between">
          <div className="flex items-start space-x-4">
            <div className="p-3 bg-accent-100 rounded-fusion">
              <ArrowsRightLeftIcon className="h-6 w-6 text-accent-600" />
            </div>
            <div className="flex-1">
              <div className="flex items-center space-x-3">
                <h3 className="text-lg font-semibold text-secondary-900">
                  UTXO Fanout Request
                </h3>
                <span className={`badge ${getStatusBadge(currentStatus)}`}>
                  {currentStatus}
                </span>
                {fanoutStatus && (
                  <span className="text-xs text-success-600">Live</span>
                )}
              </div>
              <p className="text-sm text-secondary-600 mt-1">
                Pattern: {request.fanoutPattern} • Type: {request.fanoutType === 'original-address' ? 'Original Address' : 'New Addresses'} • ID: {request.id}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-secondary-500">Output Count:</span>
                  <span className="ml-2 font-medium text-secondary-900">
                    {request.outputCount || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-secondary-500">Total Amount:</span>
                  <span className="ml-2 font-medium text-secondary-900">
                    {(request.totalOutputAmount / 100000000).toFixed(8)} BSV
                  </span>
                </div>
                <div>
                  <span className="text-secondary-500">Total Fee:</span>
                  <span className="ml-2 font-medium text-success-600">
                    Fee Delegated
                  </span>
                </div>
                <div>
                  <span className="text-secondary-500">Transactions:</span>
                  <span className="ml-2 font-medium text-secondary-900">
                    {request.transactionCount || 1}
                  </span>
                </div>
              </div>
              
              {/* Progress for processing requests */}
              {currentStatus === 'processing' && fanoutStatus && (
                <div className="mt-3">
                  <div className="flex items-center justify-between text-xs text-secondary-600 mb-1">
                    <span>Progress</span>
                    <span>{fanoutStatus.successCount || 0}/{fanoutStatus.totalTransactions || 0}</span>
                  </div>
                  <div className="w-full bg-secondary-200 rounded-full h-2">
                    <div 
                      className="bg-primary-600 h-2 rounded-full transition-all duration-300"
                      style={{ 
                        width: `${((fanoutStatus.successCount || 0) / (fanoutStatus.totalTransactions || 1)) * 100}%` 
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center space-x-2">
            {getStatusIcon(currentStatus)}
          </div>
        </div>

        <div className="flex items-center justify-between mt-4 pt-4 border-t border-secondary-200">
          <div className="text-xs text-secondary-500">
            Created: {new Date(request.createdAt).toLocaleDateString()}
          </div>
          <div className="flex items-center space-x-2">
            {currentStatus === 'pending' && (
              <>
                <button
                  onClick={() => onCancel(request.id)}
                  disabled={isCancelling}
                  className="btn-outline btn-sm text-error-600 border-error-300 hover:bg-error-50"
                >
                  Cancel
                </button>
                <button
                  onClick={() => onExecute(request.id)}
                  disabled={isExecuting}
                  className="btn-success btn-sm"
                >
                  <PlayIcon className="h-4 w-4 mr-2" />
                  Execute
                </button>
              </>
            )}
            <button
              onClick={() => onViewDetails(request)}
              className="btn-primary btn-sm"
            >
              View Details
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

const EmptyState = ({ filter, onCreateFanout, hasWallets }) => {
  if (!hasWallets) {
    return (
      <div className="text-center py-12">
        <ExclamationTriangleIcon className="mx-auto h-12 w-12 text-warning-400" />
        <h3 className="mt-2 text-sm font-medium text-secondary-900">
          No wallets available
        </h3>
        <p className="mt-1 text-sm text-secondary-500">
          You need to create a wallet before you can create UTXO fanouts.
        </p>
        <div className="mt-6">
          <a href="/wallets" className="btn-primary">
            Create Wallet
          </a>
        </div>
      </div>
    )
  }

  return (
    <div className="text-center py-12">
      <ArrowsRightLeftIcon className="mx-auto h-12 w-12 text-secondary-400" />
      <h3 className="mt-2 text-sm font-medium text-secondary-900">
        {filter === 'all' ? 'No UTXO fanout requests' : `No ${filter} requests`}
      </h3>
      <p className="mt-1 text-sm text-secondary-500">
        {filter === 'all' 
          ? 'Get started by creating your first UTXO fanout request.'
          : `No requests with ${filter} status found.`
        }
      </p>
      {filter === 'all' && (
        <div className="mt-6">
          <button onClick={onCreateFanout} className="btn-primary">
            <PlusIcon className="h-4 w-4 mr-2" />
            Create Fanout
          </button>
        </div>
      )}
    </div>
  )
}

export default UTXOFanoutPage
