import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from 'react-query'
import { 
  PlusIcon, 
  CurrencyDollarIcon,
  ClockIcon,
  CheckCircleIcon,
  XCircleIcon,
  ExclamationTriangleIcon
} from '@heroicons/react/24/outline'
import { feeDelegationAPI, walletAPI } from '../../services/api'
import { useFeeDelegationWebSocket } from '../../hooks/useWebSocket'
import LoadingSpinner from '../../components/UI/LoadingSpinner'
import CreateFeeDelegationModal from '../../components/FeeDelegation/CreateFeeDelegationModal'
import FeeDelegationDetailModal from '../../components/FeeDelegation/FeeDelegationDetailModal'
import toast from 'react-hot-toast'

const FeeDelegationPage = () => {
  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [selectedRequest, setSelectedRequest] = useState(null)
  const [filter, setFilter] = useState('all')
  const queryClient = useQueryClient()

  // Fetch fee delegation requests
  const { data: requests, isLoading, error } = useQuery(
    ['fee-delegation-requests', filter],
    () => feeDelegationAPI.getRequests({ 
      limit: 50,
      status: filter !== 'all' ? filter : undefined 
    }),
    { 
      select: data => data.data.data.requests,
      refetchInterval: 30000
    }
  )

  // Fetch wallets for dropdown
  const { data: wallets } = useQuery(
    'wallets',
    walletAPI.getWallets,
    { select: data => data.data.data.wallets }
  )

  // Fetch delegator status
  const { data: delegatorStatus } = useQuery(
    'delegator-status',
    feeDelegationAPI.getDelegatorStatus,
    { 
      select: data => data.data.status,
      refetchInterval: 60000
    }
  )

  // Cancel request mutation
  const cancelRequestMutation = useMutation(
    feeDelegationAPI.cancelRequest,
    {
      onSuccess: () => {
        queryClient.invalidateQueries('fee-delegation-requests')
        toast.success('Request cancelled successfully')
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to cancel request')
      }
    }
  )

  // Process request mutation
  const processRequestMutation = useMutation(
    ({ requestId, userSignedTx }) => feeDelegationAPI.processRequest(requestId, userSignedTx ? { userSignedTx } : {}),
    {
      onSuccess: () => {
        queryClient.invalidateQueries('fee-delegation-requests')
        toast.success('Processing started')
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to start processing')
      }
    }
  )

  const handleViewDetails = (request) => {
    setSelectedRequest(request)
    setDetailModalOpen(true)
  }

  const handleCancelRequest = (requestId) => {
    if (window.confirm('Are you sure you want to cancel this request?')) {
      cancelRequestMutation.mutate(requestId)
    }
  }

  const handleProcessRequest = (requestId) => {
    processRequestMutation.mutate({ requestId })
  }

  const getStatusIcon = (status) => {
    switch (status) {
      case 'completed':
        return <CheckCircleIcon className="h-5 w-5 text-success-500" />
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
        <LoadingSpinner size="lg" text="Loading fee delegation requests..." />
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <div className="text-error-500 mb-4">
          <CurrencyDollarIcon className="mx-auto h-12 w-12" />
        </div>
        <h3 className="text-lg font-medium text-secondary-900 mb-2">
          Failed to load requests
        </h3>
        <p className="text-secondary-500 mb-4">
          {error.response?.data?.error || 'An error occurred while loading requests'}
        </p>
        <button
          onClick={() => queryClient.invalidateQueries('fee-delegation-requests')}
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
          <h1 className="text-2xl font-bold text-secondary-900">Fee Delegation</h1>
          <p className="text-secondary-600">
            Delegate transaction fees to the platform
          </p>
        </div>
        <button
          onClick={() => setCreateModalOpen(true)}
          className="btn-primary"
          disabled={!wallets || wallets.length === 0}
        >
          <PlusIcon className="h-5 w-5 mr-2" />
          Create Request
        </button>
      </div>

      {/* Delegator Status */}
      {delegatorStatus && (
        <div className="card">
          <div className="card-body">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-secondary-900">
                  Fee Delegator Status
                </h3>
                <p className="text-sm text-secondary-600">
                  Current status of the fee delegation service
                </p>
              </div>
              <div className="text-right">
                <div className="flex items-center space-x-2">
                  <div className={`status-dot ${
                    delegatorStatus.status === 'active' ? 'status-online' : 'status-error'
                  }`} />
                  <span className={`text-sm font-medium ${
                    delegatorStatus.status === 'active' ? 'text-success-600' : 'text-error-600'
                  }`}>
                    {delegatorStatus.status === 'active' ? 'Active' : 'Inactive'}
                  </span>
                </div>
                {delegatorStatus.balance !== undefined && (
                  <p className="text-xs text-secondary-500 mt-1">
                    Balance: {(delegatorStatus.balance / 100000000).toFixed(8)} BSV
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex items-center space-x-4">
        <span className="text-sm font-medium text-secondary-700">Filter by status:</span>
        {['all', 'pending', 'processing', 'completed', 'failed', 'cancelled'].map((status) => (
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
              onCancel={handleCancelRequest}
              onProcess={handleProcessRequest}
              isCancelling={cancelRequestMutation.isLoading}
              getStatusIcon={getStatusIcon}
              getStatusBadge={getStatusBadge}
            />
          ))}
        </div>
      ) : (
        <EmptyState 
          filter={filter}
          onCreateRequest={() => setCreateModalOpen(true)}
          hasWallets={wallets && wallets.length > 0}
        />
      )}

      {/* Modals */}
      <CreateFeeDelegationModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSuccess={() => {
          queryClient.invalidateQueries('fee-delegation-requests')
          setCreateModalOpen(false)
        }}
        wallets={wallets || []}
      />

      <FeeDelegationDetailModal
        isOpen={detailModalOpen}
        onClose={() => {
          setDetailModalOpen(false)
          setSelectedRequest(null)
        }}
        request={selectedRequest}
        onCancel={handleCancelRequest}
        isCancelling={cancelRequestMutation.isLoading}
      />
    </div>
  )
}

const RequestCard = ({ 
  request, 
  onViewDetails, 
  onCancel, 
  onProcess,
  isCancelling, 
  getStatusIcon, 
  getStatusBadge 
}) => {
  const { requestStatus } = useFeeDelegationWebSocket(request.id)
  const currentStatus = requestStatus?.status || request.status

  return (
    <div className="card card-hover">
      <div className="card-body">
        <div className="flex items-start justify-between">
          <div className="flex items-start space-x-4">
            <div className="p-3 bg-primary-100 rounded-fusion">
              <CurrencyDollarIcon className="h-6 w-6 text-primary-600" />
            </div>
            <div className="flex-1">
              <div className="flex items-center space-x-3">
                <h3 className="text-lg font-semibold text-secondary-900">
                  Fee Delegation Request
                </h3>
                <span className={`badge ${getStatusBadge(currentStatus)}`}>
                  {currentStatus}
                </span>
                {requestStatus && (
                  <span className="text-xs text-success-600">Live</span>
                )}
              </div>
              <p className="text-sm text-secondary-600 mt-1">
                ID: {request.id}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-secondary-500">Total Amount:</span>
                  <span className="ml-2 font-medium text-secondary-900">
                    {(request.totalOutputAmount / 100000000).toFixed(8)} BSV
                  </span>
                </div>
                <div>
                  <span className="text-secondary-500">Estimated Fee:</span>
                  <span className="ml-2 font-medium text-secondary-900">
                    {(request.estimatedFee / 100000000).toFixed(8)} BSV
                  </span>
                </div>
                <div>
                  <span className="text-secondary-500">Outputs:</span>
                  <span className="ml-2 font-medium text-secondary-900">
                    {request.outputs?.length || 0}
                  </span>
                </div>
                <div>
                  <span className="text-secondary-500">Created:</span>
                  <span className="ml-2 font-medium text-secondary-900">
                    {new Date(request.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            {getStatusIcon(currentStatus)}
          </div>
        </div>

        <div className="flex items-center justify-between mt-4 pt-4 border-t border-secondary-200">
          <div className="text-xs text-secondary-500">
            {request.txid && (
              <span>Transaction: {request.txid.substring(0, 16)}...</span>
            )}
          </div>
          <div className="flex items-center space-x-2">
            {currentStatus === 'pending' && (
              <>
                <button
                  onClick={() => onProcess(request.id)}
                  className="btn-primary btn-sm"
                >
                  Process
                </button>
                <button
                  onClick={() => onCancel(request.id)}
                  disabled={isCancelling}
                  className="btn-outline btn-sm text-error-600 border-error-300 hover:bg-error-50"
                >
                  Cancel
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

const EmptyState = ({ filter, onCreateRequest, hasWallets }) => {
  if (!hasWallets) {
    return (
      <div className="text-center py-12">
        <ExclamationTriangleIcon className="mx-auto h-12 w-12 text-warning-400" />
        <h3 className="mt-2 text-sm font-medium text-secondary-900">
          No wallets available
        </h3>
        <p className="mt-1 text-sm text-secondary-500">
          You need to create a wallet before you can delegate fees.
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
      <CurrencyDollarIcon className="mx-auto h-12 w-12 text-secondary-400" />
      <h3 className="mt-2 text-sm font-medium text-secondary-900">
        {filter === 'all' ? 'No fee delegation requests' : `No ${filter} requests`}
      </h3>
      <p className="mt-1 text-sm text-secondary-500">
        {filter === 'all' 
          ? 'Get started by creating your first fee delegation request.'
          : `No requests with ${filter} status found.`
        }
      </p>
      {filter === 'all' && (
        <div className="mt-6">
          <button onClick={onCreateRequest} className="btn-primary">
            <PlusIcon className="h-4 w-4 mr-2" />
            Create Request
          </button>
        </div>
      )}
    </div>
  )
}

export default FeeDelegationPage
