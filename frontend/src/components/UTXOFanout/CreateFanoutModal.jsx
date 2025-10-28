import React, { useState, Fragment, useEffect } from 'react'
import { Dialog, Transition } from '@headlessui/react'
import { XMarkIcon, ArrowsRightLeftIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline'
import { useMutation, useQuery } from 'react-query'
import { utxoFanoutAPI } from '../../services/api'
import LoadingSpinner from '../UI/LoadingSpinner'
import toast from 'react-hot-toast'

const CreateFanoutModal = ({ isOpen, onClose, onSuccess, wallets, patterns }) => {
  const [formData, setFormData] = useState({
    walletId: '',
    fanoutPattern: 'equal',
    fanoutType: 'new-addresses',
    outputCount: '',
    totalAmount: '',
    outputAmount: '',
    customAmounts: [''],
    sourceUTXOs: [],
    metadata: {}
  })
  const [errors, setErrors] = useState({})
  const [preview, setPreview] = useState(null)

  // Helper functions
  const isValidForPreview = () => {
    if (!formData.walletId || !formData.fanoutPattern) return false
    
    switch (formData.fanoutPattern) {
      case 'equal':
        return Boolean(formData.outputCount && formData.outputAmount)
      case 'custom':
        return Boolean(formData.customAmounts.some(amount => amount && parseFloat(amount) > 0))
      case 'random':
        return Boolean(formData.outputCount && formData.totalAmount)
      default:
        return false
    }
  }

  const getRequestData = () => {
    const data = {
      walletId: formData.walletId,
      fanoutPattern: formData.fanoutPattern,
      fanoutType: formData.fanoutType,
      metadata: formData.metadata
    }

    switch (formData.fanoutPattern) {
      case 'equal':
        data.outputCount = parseInt(formData.outputCount)
        data.outputAmount = Math.floor(parseFloat(formData.outputAmount) * 100000000) // Convert to satoshis
        break
      case 'custom':
        data.customAmounts = formData.customAmounts
          .filter(amount => amount && parseFloat(amount) > 0)
          .map(amount => Math.floor(parseFloat(amount) * 100000000))
        break
      case 'random':
        data.outputCount = parseInt(formData.outputCount)
        data.totalAmount = Math.floor(parseFloat(formData.totalAmount) * 100000000)
        break
    }

    if (formData.sourceUTXOs.length > 0) {
      data.sourceUTXOs = formData.sourceUTXOs
    }

    return data
  }

  const createRequestMutation = useMutation(
    utxoFanoutAPI.createRequest,
    {
      onSuccess: (data) => {
        toast.success('UTXO fanout request created successfully!')
        onSuccess(data.data.request)
        handleClose()
      },
      onError: (error) => {
        const errorMessage = error.response?.data?.error || 'Failed to create request'
        toast.error(errorMessage)
        setErrors({ general: errorMessage })
      }
    }
  )

  // Get fanout preview
  const { data: previewData, isLoading: previewLoading } = useQuery(
    ['fanout-preview', formData],
    () => utxoFanoutAPI.previewFanout(getRequestData()),
    {
      enabled: isValidForPreview(),
      select: data => {
        return data.data
      },
      onSuccess: (data) => { console.log("data : ", data); setPreview(data.data);},
      onError: () => setPreview(null)
    }
  )

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: value
    }))

    console.log("name : ", name)
    console.log("value : ", value)
    // Clear error when user starts typing
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }))
    }
  }

  const handleCustomAmountChange = (index, value) => {
    const newAmounts = [...formData.customAmounts]
    newAmounts[index] = value
    setFormData(prev => ({
      ...prev,
      customAmounts: newAmounts
    }))
  }

  const addCustomAmount = () => {
    setFormData(prev => ({
      ...prev,
      customAmounts: [...prev.customAmounts, '']
    }))
  }

  const removeCustomAmount = (index) => {
    if (formData.customAmounts.length > 1) {
      const newAmounts = formData.customAmounts.filter((_, i) => i !== index)
      setFormData(prev => ({
        ...prev,
        customAmounts: newAmounts
      }))
    }
  }

  const validateForm = () => {
    const newErrors = {}

    if (!formData.walletId) {
      newErrors.walletId = 'Please select a wallet'
    }

    if (!formData.fanoutPattern) {
      newErrors.fanoutPattern = 'Please select a fanout pattern'
    }

    switch (formData.fanoutPattern) {
      case 'equal':
        if (!formData.outputCount || parseInt(formData.outputCount) < 1) {
          newErrors.outputCount = 'Output count must be at least 1'
        } else if (parseInt(formData.outputCount) > 10000) {
          newErrors.outputCount = 'Output count cannot exceed 10,000'
        }

        if (!formData.outputAmount || parseFloat(formData.outputAmount) < 0.00000016) {
          newErrors.outputAmount = 'Output amount must be at least 16 satoshis (0.00000016 BSV)'
        }
        break

      case 'custom':
        const validAmounts = formData.customAmounts.filter(amount => amount && parseFloat(amount) > 0)
        if (validAmounts.length === 0) {
          newErrors.customAmounts = 'At least one custom amount is required'
        } else {
          formData.customAmounts.forEach((amount, index) => {
            if (amount && parseFloat(amount) < 0.00000016) {
              newErrors[`customAmount_${index}`] = 'Amount must be at least 16 satoshis'
            }
          })
        }
        break

      case 'random':
        if (!formData.outputCount || parseInt(formData.outputCount) < 1) {
          newErrors.outputCount = 'Output count must be at least 1'
        } else if (parseInt(formData.outputCount) > 10000) {
          newErrors.outputCount = 'Output count cannot exceed 10,000'
        }

        if (!formData.totalAmount) {
          newErrors.totalAmount = 'Please enter a total amount'
        } else if (formData.outputCount && parseFloat(formData.totalAmount) < parseInt(formData.outputCount) * 0.00000016) {
          newErrors.totalAmount = 'Total amount too small for the number of outputs'
        }
        break
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    
    if (!validateForm()) return

    createRequestMutation.mutate(getRequestData())
  }

  const handleClose = () => {
    setFormData({
      walletId: '',
      fanoutPattern: 'equal',
      fanoutType: 'new-addresses',
      outputCount: '',
      totalAmount: '',
      outputAmount: '',
      customAmounts: [''],
      sourceUTXOs: [],
      metadata: {}
    })
    setErrors({})
    setPreview(null)
    onClose()
  }

  // Reset form when pattern changes
  useEffect(() => {
    setFormData(prev => ({
      ...prev,
      outputCount: '',
      totalAmount: '',
      outputAmount: '',
      customAmounts: ['']
    }))
    setErrors({})
    setPreview(null)
  }, [formData.fanoutPattern])

  return (
    <Transition appear show={isOpen} as={Fragment}>
      <Dialog as="div" className="relative z-50" onClose={handleClose}>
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
                    <div className="h-10 w-10 bg-accent-100 rounded-fusion flex items-center justify-center">
                      <ArrowsRightLeftIcon className="h-5 w-5 text-accent-600" />
                    </div>
                    <div>
                      <Dialog.Title className="text-lg font-semibold text-secondary-900">
                        Create UTXO Fanout Request
                      </Dialog.Title>
                      <p className="text-sm text-secondary-600">
                        Create multiple UTXOs from existing ones
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={handleClose}
                    className="p-2 text-secondary-400 hover:text-secondary-600 transition-colors"
                  >
                    <XMarkIcon className="h-5 w-5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Form */}
                  <div>
                    <form onSubmit={handleSubmit} className="space-y-6">
                      {/* General Error */}
                      {errors.general && (
                        <div className="alert-error">
                          {errors.general}
                        </div>
                      )}

                      {/* Wallet Selection */}
                      <div>
                        <label htmlFor="walletId" className="form-label">
                          Select Wallet *
                        </label>
                        <select
                          id="walletId"
                          name="walletId"
                          required
                          className={`form-select ${errors.walletId ? 'border-error-300 focus:border-error-500 focus:ring-error-500' : ''}`}
                          value={formData.walletId}
                          onChange={handleChange}
                        >
                          <option value="">Choose a wallet</option>
                          {wallets.map((wallet) => (
                            <option key={wallet.id} value={wallet.id}>
                              {wallet.name} ({(wallet.balance / 100000000).toFixed(8)} BSV)
                            </option>
                          ))}
                        </select>
                        {errors.walletId && (
                          <p className="form-error">{errors.walletId}</p>
                        )}
                      </div>

                      {/* Fanout Pattern */}
                      <div>
                        <label htmlFor="fanoutPattern" className="form-label">
                          Fanout Pattern *
                        </label>
                        <select
                          id="fanoutPattern"
                          name="fanoutPattern"
                          required
                          className={`form-select ${errors.fanoutPattern ? 'border-error-300 focus:border-error-500 focus:ring-error-500' : ''}`}
                          value={formData.fanoutPattern}
                          onChange={handleChange}
                        >
                          {patterns?.map((pattern) => (
                            <option key={pattern.id} value={pattern.id}>
                              {pattern.name}
                            </option>
                          ))}
                        </select>
                        {errors.fanoutPattern && (
                          <p className="form-error">{errors.fanoutPattern}</p>
                        )}
                        <p className="form-help">
                          {patterns?.find(p => p.id === formData.fanoutPattern)?.description}
                        </p>
                      </div>

                      {/* Fanout Type */}
                      <div>
                        <label className="form-label">
                          Fanout Type *
                        </label>
                        <div className="space-y-3">
                          <label className="flex items-start space-x-3 cursor-pointer">
                            <input
                              type="radio"
                              name="fanoutType"
                              value="new-addresses"
                              checked={formData.fanoutType === 'new-addresses'}
                              onChange={handleChange}
                              className="mt-0.5 h-4 w-4 text-primary-600 focus:ring-primary-500 border-secondary-300"
                            />
                            <div>
                              <span className="block text-sm font-medium text-secondary-900">
                                Generate to New Addresses
                              </span>
                              <span className="block text-xs text-secondary-600">
                                Create new addresses for each output (recommended for privacy)
                              </span>
                            </div>
                          </label>
                          <label className="flex items-start space-x-3 cursor-pointer">
                            <input
                              type="radio"
                              name="fanoutType"
                              value="original-address"
                              checked={formData.fanoutType === 'original-address'}
                              onChange={handleChange}
                              className="mt-0.5 h-4 w-4 text-primary-600 focus:ring-primary-500 border-secondary-300"
                            />
                            <div>
                              <span className="block text-sm font-medium text-secondary-900">
                                Generate to Original Address
                              </span>
                              <span className="block text-xs text-secondary-600">
                                Send all outputs back to the source address (self-fanout)
                              </span>
                            </div>
                          </label>
                        </div>
                      </div>

                      {/* Pattern-specific fields */}
                      {formData.fanoutPattern === 'equal' && (
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label htmlFor="outputCount" className="form-label">
                              Number of Outputs *
                            </label>
                            <input
                              id="outputCount"
                              name="outputCount"
                              type="number"
                              min="1"
                              max="10000"
                              required
                              className={`form-input ${errors.outputCount ? 'border-error-300 focus:border-error-500 focus:ring-error-500' : ''}`}
                              placeholder="100"
                              value={formData.outputCount}
                              onChange={handleChange}
                            />
                            {errors.outputCount && (
                              <p className="form-error">{errors.outputCount}</p>
                            )}
                          </div>
                          <div>
                            <label htmlFor="outputAmount" className="form-label">
                              Amount per Output (BSV) *
                            </label>
                            <input
                              id="outputAmount"
                              name="outputAmount"
                              type="number"
                              step="0.00000001"
                              min="0.00000016"
                              required
                              className={`form-input ${errors.outputAmount ? 'border-error-300 focus:border-error-500 focus:ring-error-500' : ''}`}
                              placeholder="0.00100000"
                              value={formData.outputAmount}
                              onChange={handleChange}
                            />
                            {errors.outputAmount && (
                              <p className="form-error">{errors.outputAmount}</p>
                            )}
                          </div>
                        </div>
                      )}

                      {formData.fanoutPattern === 'custom' && (
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <label className="form-label">Custom Amounts (BSV) *</label>
                            <button
                              type="button"
                              onClick={addCustomAmount}
                              className="btn-outline btn-sm"
                            >
                              <PlusIcon className="h-4 w-4 mr-2" />
                              Add Amount
                            </button>
                          </div>
                          <div className="space-y-3">
                            {formData.customAmounts.map((amount, index) => (
                              <div key={index} className="flex items-center space-x-2">
                                <input
                                  type="number"
                                  step="0.00000001"
                                  min="0.00000016"
                                  className={`form-input flex-1 ${errors[`customAmount_${index}`] ? 'border-error-300 focus:border-error-500 focus:ring-error-500' : ''}`}
                                  placeholder="0.00100000"
                                  value={amount}
                                  onChange={(e) => handleCustomAmountChange(index, e.target.value)}
                                />
                                {formData.customAmounts.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => removeCustomAmount(index)}
                                    className="p-2 text-error-400 hover:text-error-600"
                                  >
                                    <TrashIcon className="h-4 w-4" />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                          {errors.customAmounts && (
                            <p className="form-error">{errors.customAmounts}</p>
                          )}
                        </div>
                      )}

                      {formData.fanoutPattern === 'random' && (
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label htmlFor="outputCount" className="form-label">
                              Number of Outputs *
                            </label>
                            <input
                              id="outputCount"
                              name="outputCount"
                              type="number"
                              min="1"
                              max="10000"
                              required
                              className={`form-input ${errors.outputCount ? 'border-error-300 focus:border-error-500 focus:ring-error-500' : ''}`}
                              placeholder="100"
                              value={formData.outputCount}
                              onChange={handleChange}
                            />
                            {errors.outputCount && (
                              <p className="form-error">{errors.outputCount}</p>
                            )}
                          </div>
                          <div>
                            <label htmlFor="totalAmount" className="form-label">
                              Total Amount (BSV) *
                            </label>
                            <input
                              id="totalAmount"
                              name="totalAmount"
                              type="number"
                              step="0.00000001"
                              min="0.00000016"
                              required
                              className={`form-input ${errors.totalAmount ? 'border-error-300 focus:border-error-500 focus:ring-error-500' : ''}`}
                              placeholder="0.10000000"
                              value={formData.totalAmount}
                              onChange={handleChange}
                            />
                            {errors.totalAmount && (
                              <p className="form-error">{errors.totalAmount}</p>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Actions */}
                      <div className="flex items-center justify-end space-x-3 pt-4">
                        <button
                          type="button"
                          onClick={handleClose}
                          className="btn-outline"
                          disabled={createRequestMutation.isLoading}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="btn-primary"
                          disabled={createRequestMutation.isLoading}
                        >
                          {createRequestMutation.isLoading ? (
                            <>
                              <LoadingSpinner size="sm" color="white" className="mr-2" />
                              Creating...
                            </>
                          ) : (
                            'Create Request'
                          )}
                        </button>
                      </div>
                    </form>
                  </div>

                  {/* Preview */}
                  <div>
                    <div className="card">
                      <div className="card-header">
                        <h3 className="text-lg font-semibold text-secondary-900">
                          Fanout Preview
                        </h3>
                        <p className="text-sm text-secondary-600">
                          Preview of your fanout configuration
                        </p>
                      </div>
                      <div className="card-body">
                        {previewLoading ? (
                          <div className="flex justify-center py-8">
                            <LoadingSpinner text="Generating preview..." />
                          </div>
                        ) : preview ? (
                          <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-4 text-sm">
                              <div>
                                <span className="text-secondary-600">Total Input:</span>
                                <p className="font-medium text-secondary-900">
                                  {preview.totalInputAmount ? (preview.totalInputAmount / 100000000).toFixed(8) : 'N/A'} BSV
                                </p>
                              </div>
                              <div>
                                <span className="text-secondary-600">Total Output:</span>
                                <p className="font-medium text-secondary-900">
                                  {preview.totalOutputAmount ? (preview.totalOutputAmount / 100000000).toFixed(8) : 'N/A'} BSV
                                </p>
                              </div>
                              <div>
                                <span className="text-secondary-600">Total Fee:</span>
                                <p className="font-medium text-secondary-900">
                                  <span className="text-success-600">Fee Delegated</span>
                                  <span className="text-xs text-secondary-500 block">No fees deducted</span>
                                </p>
                              </div>
                              <div>
                                <span className="text-secondary-600">Transactions:</span>
                                <p className="font-medium text-secondary-900">
                                  {preview.transactionCount || 'N/A'}
                                </p>
                              </div>
                            </div>

                            {preview.plan?.transactions && Array.isArray(preview.plan.transactions) && (
                              <div className="pt-4 border-t border-secondary-200">
                                <h4 className="text-sm font-medium text-secondary-900 mb-2">
                                  Transaction Breakdown
                                </h4>
                                <div className="space-y-2 max-h-40 overflow-y-auto">
                                  {preview.plan.transactions.map((tx, index) => (
                                    <div key={index} className="text-xs bg-secondary-50 p-2 rounded">
                                      <div className="flex justify-between">
                                        <span>Transaction {index + 1}</span>
                                        <span>{tx.outputs?.length || 0} outputs</span>
                                      </div>
                                      <div className="flex justify-between text-secondary-600">
                                        <span>Fee: <span className="text-success-600">Delegated</span></span>
                                        <span>Size: ~{tx.estimatedSize || 'N/A'} bytes</span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* If preview is an array (transactions), render them directly */}
                            {Array.isArray(preview) && (
                              <div className="pt-4 border-t border-secondary-200">
                                <h4 className="text-sm font-medium text-secondary-900 mb-2">
                                  Transaction Breakdown
                                </h4>
                                <div className="space-y-2 max-h-40 overflow-y-auto">
                                  {preview.map((tx, index) => (
                                    <div key={index} className="text-xs bg-secondary-50 p-2 rounded">
                                      <div className="flex justify-between">
                                        <span>Transaction {index + 1}</span>
                                        <span>{tx.outputs?.length || 0} outputs</span>
                                      </div>
                                      <div className="flex justify-between text-secondary-600">
                                        <span>Fee: <span className="text-success-600">Delegated</span></span>
                                        <span>Size: ~{tx.estimatedSize || 'N/A'} bytes</span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="text-center py-8">
                            <ArrowsRightLeftIcon className="mx-auto h-12 w-12 text-secondary-400" />
                            <p className="text-sm text-secondary-500 mt-2">
                              Fill in the form to see a preview
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </Dialog>
    </Transition>
  )
}

export default CreateFanoutModal
