import React, { Fragment } from 'react'
import { Dialog, Transition } from '@headlessui/react'
import { 
  XMarkIcon, 
  ArrowsRightLeftIcon,
  DocumentDuplicateIcon,
  ArrowTopRightOnSquareIcon,
  CheckCircleIcon,
  XCircleIcon,
  ClockIcon,
  PlayIcon,
  ExclamationTriangleIcon
} from '@heroicons/react/24/outline'
import { useFanoutWebSocket } from '../../hooks/useWebSocket'
import LoadingSpinner from '../UI/LoadingSpinner'
import toast from 'react-hot-toast'

const FanoutDetailModal = ({ 
  isOpen, 
  onClose, 
  request, 
  onExecute, 
  onCancel, 
  isExecuting, 
  isCancelling 
}) => {
  const { fanoutStatus } = useFanoutWebSocket(request?.id)
  
  if (!request) return null

  const currentStatus = fanoutStatus?.status || request.status
  const currentData = { ...request, ...fanoutStatus }

  const copyToClipboard = (text, label = 'Text') => {
    navigator.clipboard.writeText(text)
    toast.success(`${label} copied to clipboard`)
  }

  const getStatusIcon = (status) => {
    switch (status) {
      case 'completed':
        return <CheckCircleIcon className="h-6 w-6 text-success-500" />
      case 'partial':
        return <ExclamationTriangleIcon className="h-6 w-6 text-warning-500" />
      case 'failed':
      case 'expired':
        return <XCircleIcon className="h-6 w-6 text-error-500" />
      case 'processing':
        return <LoadingSpinner size="sm" />
      case 'cancelled':
        return <XCircleIcon className="h-6 w-6 text-secondary-500" />
      default:
        return <ClockIcon className="h-6 w-6 text-warning-500" />
    }
  }

  const getStatusColor = (status) => {
    switch (status) {
      case 'completed':
        return 'text-success-600 bg-success-50 border-success-200'
      case 'partial':
        return 'text-warning-600 bg-warning-50 border-warning-200'
      case 'failed':
      case 'expired':
        return 'text-error-600 bg-error-50 border-error-200'
      case 'processing':
        return 'text-primary-600 bg-primary-50 border-primary-200'
      case 'cancelled':
        return 'text-secondary-600 bg-secondary-50 border-secondary-200'
      default:
        return 'text-warning-600 bg-warning-50 border-warning-200'
    }
  }

  return (
    <Transition appear show={isOpen} as={Fragment}>
      <Dialog as="div" className="relative z-50" onClose={onClose}>
        <Transition.Child
          as={Fragment}
          enter="ease-out duration-300"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-200"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-black bg-opacity-25" />
        </Transition.Child>

        <div className="fixed inset-0 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4 text-center">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-300"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-200"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <Dialog.Panel className="w-full max-w-6xl transform overflow-hidden rounded-fusion bg-white p-6 text-left align-middle shadow-fusion-xl transition-all">
                {/* Header */}
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center space-x-3">
                    <div className="h-10 w-10 bg-accent-100 rounded-fusion flex items-center justify-center">
                      <ArrowsRightLeftIcon className="h-5 w-5 text-accent-600" />
                    </div>
                    <div>
                      <Dialog.Title className="text-lg font-semibold text-secondary-900">
                        UTXO Fanout Request Details
                      </Dialog.Title>
                      <p className="text-sm text-secondary-600">
                        Request ID: {request.id}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={onClose}
                    className="p-2 text-secondary-400 hover:text-secondary-600 transition-colors"
                  >
                    <XMarkIcon className="h-5 w-5" />
                  </button>
                </div>

                {/* Status Banner */}
                <div className={`p-4 rounded-fusion border mb-6 ${getStatusColor(currentStatus)}`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      {getStatusIcon(currentStatus)}
                      <div>
                        <h3 className="font-medium">
                          Status: {currentStatus.charAt(0).toUpperCase() + currentStatus.slice(1)}
                          {fanoutStatus && (
                            <span className="ml-2 text-xs">• Live Updates</span>
                          )}
                        </h3>
                        {currentData.message && (
                          <p className="text-sm mt-1">{currentData.message}</p>
                        )}
                        {currentStatus === 'processing' && currentData.successCount !== undefined && (
                          <div className="mt-2">
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span>Progress</span>
                              <span>{currentData.successCount}/{currentData.totalTransactions}</span>
                            </div>
                            <div className="w-64 bg-white bg-opacity-50 rounded-full h-2">
                              <div 
                                className="bg-current h-2 rounded-full transition-all duration-300"
                                style={{ 
                                  width: `${(currentData.successCount / currentData.totalTransactions) * 100}%` 
                                }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center space-x-2">
                      {currentStatus === 'pending' && (
                        <>
                          <button
                            onClick={() => onCancel(request.id)}
                            disabled={isCancelling}
                            className="btn-outline btn-sm text-error-600 border-error-300 hover:bg-error-50"
                          >
                            {isCancelling ? 'Cancelling...' : 'Cancel'}
                          </button>
                          <button
                            onClick={() => onExecute(request.id)}
                            disabled={isExecuting}
                            className="btn-success btn-sm"
                          >
                            <PlayIcon className="h-4 w-4 mr-2" />
                            {isExecuting ? 'Executing...' : 'Execute'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Request Information */}
                  <div className="space-y-6">
                    <div className="card">
                      <div className="card-header">
                        <h3 className="text-lg font-semibold text-secondary-900">
                          Request Information
                        </h3>
                      </div>
                      <div className="card-body space-y-4">
                        <div className="space-y-3 text-sm">
                          <div>
                            <span className="text-secondary-600">Pattern:</span>
                            <p className="font-medium text-secondary-900 capitalize">
                              {request.fanoutPattern}
                            </p>
                          </div>
                          <div>
                            <span className="text-secondary-600">Created:</span>
                            <p className="font-medium text-secondary-900">
                              {new Date(request.createdAt).toLocaleString()}
                            </p>
                          </div>
                          <div>
                            <span className="text-secondary-600">Expires:</span>
                            <p className="font-medium text-secondary-900">
                              {new Date(request.expiresAt).toLocaleString()}
                            </p>
                          </div>
                          <div>
                            <span className="text-secondary-600">Wallet ID:</span>
                            <div className="flex items-center space-x-2">
                              <p className="font-mono text-xs text-secondary-900">
                                {request.walletId.substring(0, 16)}...
                              </p>
                              <button
                                onClick={() => copyToClipboard(request.walletId, 'Wallet ID')}
                                className="p-1 text-secondary-400 hover:text-secondary-600"
                              >
                                <DocumentDuplicateIcon className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Summary */}
                    <div className="card">
                      <div className="card-header">
                        <h3 className="text-lg font-semibold text-secondary-900">
                          Summary
                        </h3>
                      </div>
                      <div className="card-body space-y-4">
                        <div className="grid grid-cols-1 gap-3 text-sm">
                          <div className="flex justify-between">
                            <span className="text-secondary-600">Output Count:</span>
                            <span className="font-medium text-secondary-900">
                              {request.outputCount || 'N/A'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-secondary-600">Total Amount:</span>
                            <span className="font-medium text-secondary-900">
                              {(request.totalOutputAmount / 100000000).toFixed(8)} BSV
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-secondary-600">Total Fee:</span>
                            <span className="font-medium text-secondary-900">
                              {(request.totalFee / 100000000).toFixed(8)} BSV
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-secondary-600">Transactions:</span>
                            <span className="font-medium text-secondary-900">
                              {request.transactionCount || 1}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Execution Results */}
                  <div className="space-y-6">
                    {currentData.results && (
                      <div className="card">
                        <div className="card-header">
                          <h3 className="text-lg font-semibold text-secondary-900">
                            Execution Results
                          </h3>
                          <p className="text-sm text-secondary-600">
                            {currentData.successCount || 0} of {currentData.results.length} transactions successful
                          </p>
                        </div>
                        <div className="card-body">
                          <div className="space-y-3 max-h-64 overflow-y-auto">
                            {currentData.results.map((result, index) => (
                              <div key={index} className="flex items-center justify-between p-3 bg-secondary-50 rounded-fusion">
                                <div className="flex items-center space-x-3">
                                  {result.status === 'success' ? (
                                    <CheckCircleIcon className="h-4 w-4 text-success-500" />
                                  ) : (
                                    <XCircleIcon className="h-4 w-4 text-error-500" />
                                  )}
                                  <div>
                                    <p className="text-sm font-medium text-secondary-900">
                                      Transaction {result.transactionIndex + 1}
                                    </p>
                                    {result.txid && (
                                      <p className="text-xs font-mono text-secondary-600">
                                        {result.txid.substring(0, 16)}...
                                      </p>
                                    )}
                                    {result.error && (
                                      <p className="text-xs text-error-600">
                                        {result.error}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center space-x-2">
                                  {result.txid && (
                                    <>
                                      <button
                                        onClick={() => copyToClipboard(result.txid, 'Transaction ID')}
                                        className="p-1 text-secondary-400 hover:text-secondary-600"
                                      >
                                        <DocumentDuplicateIcon className="h-3 w-3" />
                                      </button>
                                      <a
                                        href={`https://whatsonchain.com/tx/${result.txid}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="p-1 text-secondary-400 hover:text-secondary-600"
                                      >
                                        <ArrowTopRightOnSquareIcon className="h-3 w-3" />
                                      </a>
                                    </>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Timeline */}
                    <div className="card">
                      <div className="card-header">
                        <h3 className="text-lg font-semibold text-secondary-900">
                          Request Timeline
                        </h3>
                      </div>
                      <div className="card-body">
                        <div className="space-y-4">
                          <div className="flex items-center space-x-3">
                            <div className="h-2 w-2 bg-primary-500 rounded-full"></div>
                            <div>
                              <p className="text-sm font-medium text-secondary-900">Request Created</p>
                              <p className="text-xs text-secondary-500">
                                {new Date(request.createdAt).toLocaleString()}
                              </p>
                            </div>
                          </div>

                          {request.updatedAt !== request.createdAt && (
                            <div className="flex items-center space-x-3">
                              <div className="h-2 w-2 bg-warning-500 rounded-full"></div>
                              <div>
                                <p className="text-sm font-medium text-secondary-900">Last Updated</p>
                                <p className="text-xs text-secondary-500">
                                  {new Date(request.updatedAt).toLocaleString()}
                                </p>
                              </div>
                            </div>
                          )}

                          {currentData.completedAt && (
                            <div className="flex items-center space-x-3">
                              <div className="h-2 w-2 bg-success-500 rounded-full"></div>
                              <div>
                                <p className="text-sm font-medium text-secondary-900">
                                  {currentStatus === 'completed' ? 'Completed' : 'Partially Completed'}
                                </p>
                                <p className="text-xs text-secondary-500">
                                  {new Date(currentData.completedAt).toLocaleString()}
                                </p>
                              </div>
                            </div>
                          )}

                          {currentData.cancelledAt && (
                            <div className="flex items-center space-x-3">
                              <div className="h-2 w-2 bg-secondary-500 rounded-full"></div>
                              <div>
                                <p className="text-sm font-medium text-secondary-900">Cancelled</p>
                                <p className="text-xs text-secondary-500">
                                  {new Date(currentData.cancelledAt).toLocaleString()}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Transaction Plan */}
                  <div className="space-y-6">
                    {request.fanoutPlan && (
                      <div className="card">
                        <div className="card-header">
                          <h3 className="text-lg font-semibold text-secondary-900">
                            Transaction Plan
                          </h3>
                          <p className="text-sm text-secondary-600">
                            Planned transaction breakdown
                          </p>
                        </div>
                        <div className="card-body">
                          <div className="space-y-3 max-h-64 overflow-y-auto">
                            {request.fanoutPlan.transactions?.map((tx, index) => (
                              <div key={index} className="p-3 bg-secondary-50 rounded-fusion">
                                <div className="flex justify-between items-start mb-2">
                                  <span className="text-sm font-medium text-secondary-900">
                                    Transaction {index + 1}
                                  </span>
                                  <span className="text-xs text-secondary-600">
                                    {tx.outputs?.length || 0} outputs
                                  </span>
                                </div>
                                <div className="grid grid-cols-2 gap-2 text-xs text-secondary-600">
                                  <div>
                                    Fee: {(tx.estimatedFee / 100000000).toFixed(8)} BSV
                                  </div>
                                  <div>
                                    Size: ~{tx.estimatedSize} bytes
                                  </div>
                                </div>
                                {tx.change > 0 && (
                                  <div className="text-xs text-secondary-600 mt-1">
                                    Change: {(tx.change / 100000000).toFixed(8)} BSV
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Metadata */}
                    {request.metadata && Object.keys(request.metadata).length > 0 && (
                      <div className="card">
                        <div className="card-header">
                          <h3 className="text-lg font-semibold text-secondary-900">
                            Metadata
                          </h3>
                        </div>
                        <div className="card-body">
                          <div className="space-y-2 text-sm">
                            {Object.entries(request.metadata).map(([key, value]) => (
                              <div key={key} className="flex justify-between">
                                <span className="text-secondary-600 capitalize">{key}:</span>
                                <span className="font-medium text-secondary-900">
                                  {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-end space-x-3 pt-6 border-t border-secondary-200">
                  <button
                    onClick={onClose}
                    className="btn-outline"
                  >
                    Close
                  </button>
                  {currentData.results?.some(r => r.txid) && (
                    <button
                      onClick={() => {
                        const txids = currentData.results
                          .filter(r => r.txid)
                          .map(r => r.txid)
                          .join('\n')
                        copyToClipboard(txids, 'Transaction IDs')
                      }}
                      className="btn-secondary"
                    >
                      <DocumentDuplicateIcon className="h-4 w-4 mr-2" />
                      Copy All TXIDs
                    </button>
                  )}
                </div>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </Dialog>
    </Transition>
  )
}

export default FanoutDetailModal
