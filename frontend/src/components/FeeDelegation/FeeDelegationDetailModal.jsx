import React, { Fragment } from 'react'
import { Dialog, Transition } from '@headlessui/react'
import { 
  XMarkIcon, 
  CurrencyDollarIcon,
  DocumentDuplicateIcon,
  ArrowTopRightOnSquareIcon,
  CheckCircleIcon,
  XCircleIcon,
  ClockIcon
} from '@heroicons/react/24/outline'
import { useFeeDelegationWebSocket } from '../../hooks/useWebSocket'
import LoadingSpinner from '../UI/LoadingSpinner'
import toast from 'react-hot-toast'

const FeeDelegationDetailModal = ({ isOpen, onClose, request, onCancel, isCancelling }) => {
  const { requestStatus } = useFeeDelegationWebSocket(request?.id)
  
  if (!request) return null

  const currentStatus = requestStatus?.status || request.status
  const currentData = { ...request, ...requestStatus }

  const copyToClipboard = (text, label = 'Text') => {
    navigator.clipboard.writeText(text)
    toast.success(`${label} copied to clipboard`)
  }

  const getStatusIcon = (status) => {
    switch (status) {
      case 'completed':
        return <CheckCircleIcon className="h-6 w-6 text-success-500" />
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
              <Dialog.Panel className="w-full max-w-4xl transform overflow-hidden rounded-fusion bg-white p-6 text-left align-middle shadow-fusion-xl transition-all">
                {/* Header */}
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center space-x-3">
                    <div className="h-10 w-10 bg-primary-100 rounded-fusion flex items-center justify-center">
                      <CurrencyDollarIcon className="h-5 w-5 text-primary-600" />
                    </div>
                    <div>
                      <Dialog.Title className="text-lg font-semibold text-secondary-900">
                        Fee Delegation Request Details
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
                          {requestStatus && (
                            <span className="ml-2 text-xs">• Live Updates</span>
                          )}
                        </h3>
                        {currentData.message && (
                          <p className="text-sm mt-1">{currentData.message}</p>
                        )}
                      </div>
                    </div>
                    {currentStatus === 'pending' && (
                      <button
                        onClick={() => onCancel(request.id)}
                        disabled={isCancelling}
                        className="btn-outline btn-sm text-error-600 border-error-300 hover:bg-error-50"
                      >
                        {isCancelling ? 'Cancelling...' : 'Cancel Request'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Request Information */}
                  <div className="space-y-6">
                    <div className="card">
                      <div className="card-header">
                        <h3 className="text-lg font-semibold text-secondary-900">
                          Request Information
                        </h3>
                      </div>
                      <div className="card-body space-y-4">
                        <div className="grid grid-cols-2 gap-4 text-sm">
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
                          <div>
                            <span className="text-secondary-600">Fee Rate:</span>
                            <p className="font-medium text-secondary-900">
                              {request.feeRate || 'Default'} sat/byte
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Transaction Details */}
                    <div className="card">
                      <div className="card-header">
                        <h3 className="text-lg font-semibold text-secondary-900">
                          Transaction Details
                        </h3>
                      </div>
                      <div className="card-body space-y-4">
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          <div>
                            <span className="text-secondary-600">Total Output Amount:</span>
                            <p className="font-medium text-secondary-900">
                              {(request.totalOutputAmount / 100000000).toFixed(8)} BSV
                            </p>
                            <p className="text-xs text-secondary-500">
                              {request.totalOutputAmount.toLocaleString()} satoshis
                            </p>
                          </div>
                          <div>
                            <span className="text-secondary-600">Estimated Fee:</span>
                            <p className="font-medium text-secondary-900">
                              {(request.estimatedFee / 100000000).toFixed(8)} BSV
                            </p>
                            <p className="text-xs text-secondary-500">
                              {request.estimatedFee.toLocaleString()} satoshis
                            </p>
                          </div>
                          <div>
                            <span className="text-secondary-600">Estimated Size:</span>
                            <p className="font-medium text-secondary-900">
                              {request.estimatedSize} bytes
                            </p>
                          </div>
                          <div>
                            <span className="text-secondary-600">Number of Outputs:</span>
                            <p className="font-medium text-secondary-900">
                              {request.outputs?.length || 0}
                            </p>
                          </div>
                        </div>

                        {currentData.txid && (
                          <div className="pt-4 border-t border-secondary-200">
                            <span className="text-secondary-600">Transaction ID:</span>
                            <div className="flex items-center space-x-2 mt-1">
                              <p className="font-mono text-sm text-secondary-900 break-all">
                                {currentData.txid}
                              </p>
                              <button
                                onClick={() => copyToClipboard(currentData.txid, 'Transaction ID')}
                                className="p-1 text-secondary-400 hover:text-secondary-600 flex-shrink-0"
                              >
                                <DocumentDuplicateIcon className="h-4 w-4" />
                              </button>
                              <a
                                href={`https://whatsonchain.com/tx/${currentData.txid}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1 text-secondary-400 hover:text-secondary-600 flex-shrink-0"
                              >
                                <ArrowTopRightOnSquareIcon className="h-4 w-4" />
                              </a>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Outputs */}
                  <div className="space-y-6">
                    <div className="card">
                      <div className="card-header">
                        <h3 className="text-lg font-semibold text-secondary-900">
                          Transaction Outputs
                        </h3>
                      </div>
                      <div className="card-body">
                        {request.outputs && request.outputs.length > 0 ? (
                          <div className="space-y-4">
                            {request.outputs.map((output, index) => (
                              <div key={index} className="p-3 bg-secondary-50 rounded-fusion">
                                <div className="flex items-center justify-between mb-2">
                                  <span className="text-sm font-medium text-secondary-900">
                                    Output {index + 1}
                                  </span>
                                  <span className="text-sm font-medium text-secondary-900">
                                    {(output.amount / 100000000).toFixed(8)} BSV
                                  </span>
                                </div>
                                <div className="flex items-center space-x-2">
                                  <p className="font-mono text-xs text-secondary-600 break-all flex-1">
                                    {output.address}
                                  </p>
                                  <button
                                    onClick={() => copyToClipboard(output.address, 'Address')}
                                    className="p-1 text-secondary-400 hover:text-secondary-600 flex-shrink-0"
                                  >
                                    <DocumentDuplicateIcon className="h-3 w-3" />
                                  </button>
                                </div>
                                <p className="text-xs text-secondary-500 mt-1">
                                  {output.amount.toLocaleString()} satoshis
                                </p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm text-secondary-500">No outputs available</p>
                        )}
                      </div>
                    </div>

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
                                <p className="text-sm font-medium text-secondary-900">Completed</p>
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
                </div>

                {/* Actions */}
                <div className="flex items-center justify-end space-x-3 pt-6 border-t border-secondary-200">
                  <button
                    onClick={onClose}
                    className="btn-outline"
                  >
                    Close
                  </button>
                  {currentData.txid && (
                    <a
                      href={`https://whatsonchain.com/tx/${currentData.txid}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-primary"
                    >
                      <ArrowTopRightOnSquareIcon className="h-4 w-4 mr-2" />
                      View on WhatsOnChain
                    </a>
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

export default FeeDelegationDetailModal
