import React, { useState, Fragment } from 'react'
import { Dialog, Transition } from '@headlessui/react'
import { XMarkIcon, CurrencyDollarIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline'
import { useMutation, useQuery, useQueryClient } from 'react-query'
import { feeDelegationAPI } from '../../services/api'
import LoadingSpinner from '../UI/LoadingSpinner'
import toast from 'react-hot-toast'

const CreateFeeDelegationModal = ({ isOpen, onClose, onSuccess, wallets }) => {
  const queryClient = useQueryClient()
  const [formData, setFormData] = useState({
    walletId: '',
    delegatorWalletId: '',
    outputs: [{ address: '', amount: '' }],
    feeRate: '',
    metadata: {}
  })
  const [errors, setErrors] = useState({})
  const [feeEstimation, setFeeEstimation] = useState(null)

  const processRequestMutation = useMutation(
    ({ requestId, userSignedTx }) => feeDelegationAPI.processRequest(requestId, userSignedTx ? { userSignedTx } : {}),
    {
      onSuccess: () => {
        queryClient.invalidateQueries('fee-delegation-requests')
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to process request')
      }
    }
  )

  const createRequestMutation = useMutation(
    feeDelegationAPI.createRequest,
    {
      onSuccess: (data) => {
        toast.success('Fee delegation request created successfully!')
        const createdRequest = data?.data?.data?.request || data?.data?.request || data?.request
        if (createdRequest?.id) {
          processRequestMutation.mutate({ requestId: createdRequest.id })
        }
        onSuccess(createdRequest)
        handleClose()
      },
      onError: (error) => {
        const errorMessage = error.response?.data?.error || 'Failed to create request'
        toast.error(errorMessage)
        setErrors({ general: errorMessage })
      }
    }
  )

  // Get fee estimation
  const { data: estimation, isLoading: estimationLoading } = useQuery(
    ['fee-estimation', formData.outputs.length, 1, formData.feeRate],
    () => feeDelegationAPI.getFeeEstimation({
      inputCount: 1, // Simplified for now
      outputCount: formData.outputs.length,
      feeRate: formData.feeRate || undefined
    }),
    {
      enabled: Boolean(formData.outputs.length > 0 && formData.outputs.some(o => o.address && o.amount)),
      select: data => data.data.data.estimation,
      onSuccess: (data) => setFeeEstimation(data)
    }
  )

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: value
    }))
    // Clear error when user starts typing
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }))
    }
  }

  const handleOutputChange = (index, field, value) => {
    const newOutputs = [...formData.outputs]
    newOutputs[index] = { ...newOutputs[index], [field]: value }
    setFormData(prev => ({
      ...prev,
      outputs: newOutputs
    }))
    
    // Clear output errors
    if (errors[`output_${index}_${field}`]) {
      setErrors(prev => ({
        ...prev,
        [`output_${index}_${field}`]: ''
      }))
    }
  }

  const addOutput = () => {
    setFormData(prev => ({
      ...prev,
      outputs: [...prev.outputs, { address: '', amount: '' }]
    }))
  }

  const removeOutput = (index) => {
    if (formData.outputs.length > 1) {
      const newOutputs = formData.outputs.filter((_, i) => i !== index)
      setFormData(prev => ({
        ...prev,
        outputs: newOutputs
      }))
    }
  }

  const validateForm = () => {
    const newErrors = {}

    if (!formData.walletId) {
      newErrors.walletId = 'Please select a wallet'
    }

    formData.outputs.forEach((output, index) => {
      if (!output.address.trim()) {
        newErrors[`output_${index}_address`] = 'Address is required'
      } else if (!/^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(output.address.trim())) {
        newErrors[`output_${index}_address`] = 'Invalid BSV address format'
      }

      if (!output.amount) {
        newErrors[`output_${index}_amount`] = 'Amount is required'
      } else {
        const amount = parseFloat(output.amount)
        if (isNaN(amount) || amount <= 0) {
          newErrors[`output_${index}_amount`] = 'Amount must be greater than 0'
        } else if (amount < 0.00000016) {
          newErrors[`output_${index}_amount`] = 'Amount must be at least 16 satoshis (0.00000016 BSV)'
        }
      }
    })

    if (formData.feeRate && (isNaN(parseFloat(formData.feeRate)) || parseFloat(formData.feeRate) < 0.1)) {
      newErrors.feeRate = 'Fee rate must be at least 0.1 satoshis per byte'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    
    if (!validateForm()) return

    const requestData = {
      walletId: formData.walletId,
      outputs: formData.outputs.map(output => ({
        address: output.address.trim(),
        amount: Math.floor(parseFloat(output.amount) * 100000000)
      })),
      feeRate: formData.feeRate ? parseFloat(formData.feeRate) : undefined,
      metadata: formData.metadata
    }
    if (formData.delegatorWalletId) {
      requestData.delegatorWalletId = formData.delegatorWalletId
    }

    createRequestMutation.mutate(requestData)
  }

  const handleClose = () => {
    setFormData({
      walletId: '',
      delegatorWalletId: '',
      outputs: [{ address: '', amount: '' }],
      feeRate: '',
      metadata: {}
    })
    setErrors({})
    setFeeEstimation(null)
    onClose()
  }

  const totalAmount = formData.outputs.reduce((sum, output) => {
    const amount = parseFloat(output.amount) || 0
    return sum + amount
  }, 0)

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
              <Dialog.Panel className="w-full max-w-2xl transform overflow-hidden rounded-fusion bg-white p-6 text-left align-middle shadow-fusion-xl transition-all">
                {/* Header */}
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center space-x-3">
                    <div className="h-10 w-10 bg-primary-100 rounded-fusion flex items-center justify-center">
                      <CurrencyDollarIcon className="h-5 w-5 text-primary-600" />
                    </div>
                    <div>
                      <Dialog.Title className="text-lg font-semibold text-secondary-900">
                        Create Fee Delegation Request
                      </Dialog.Title>
                      <p className="text-sm text-secondary-600">
                        Delegate transaction fees to the platform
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

                {/* Form */}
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

                  {/* Delegator Wallet Selection (optional) */}
                  <div>
                    <label htmlFor="delegatorWalletId" className="form-label">
                      Delegator Wallet (Fee Payer) — Optional
                    </label>
                    <select
                      id="delegatorWalletId"
                      name="delegatorWalletId"
                      className="form-select"
                      value={formData.delegatorWalletId}
                      onChange={handleChange}
                    >
                      <option value="">Use platform delegator</option>
                      {wallets.map((wallet) => (
                        <option key={wallet.id} value={wallet.id}>
                          {wallet.name} ({(wallet.balance / 100000000).toFixed(8)} BSV)
                        </option>
                      ))}
                    </select>
                    <p className="form-help">
                      If selected, this wallet will fund the network fee; the sender wallet only pays outputs.
                    </p>
                  </div>

                  {/* Outputs */}
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <label className="form-label">Transaction Outputs *</label>
                      <button
                        type="button"
                        onClick={addOutput}
                        className="btn-outline btn-sm"
                      >
                        <PlusIcon className="h-4 w-4 mr-2" />
                        Add Output
                      </button>
                    </div>
                    
                    <div className="space-y-4">
                      {formData.outputs.map((output, index) => (
                        <div key={index} className="p-4 border border-secondary-200 rounded-fusion">
                          <div className="flex items-center justify-between mb-3">
                            <h4 className="text-sm font-medium text-secondary-900">
                              Output {index + 1}
                            </h4>
                            {formData.outputs.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeOutput(index)}
                                className="p-1 text-error-400 hover:text-error-600"
                              >
                                <TrashIcon className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                          
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="form-label">
                                Recipient Address
                              </label>
                              <input
                                type="text"
                                className={`form-input ${errors[`output_${index}_address`] ? 'border-error-300 focus:border-error-500 focus:ring-error-500' : ''}`}
                                placeholder="Enter BSV address"
                                value={output.address}
                                onChange={(e) => handleOutputChange(index, 'address', e.target.value)}
                              />
                              {errors[`output_${index}_address`] && (
                                <p className="form-error">{errors[`output_${index}_address`]}</p>
                              )}
                            </div>
                            
                            <div>
                              <label className="form-label">
                                Amount (BSV)
                              </label>
                              <input
                                type="number"
                                step="0.00000001"
                                min="0.00000016"
                                className={`form-input ${errors[`output_${index}_amount`] ? 'border-error-300 focus:border-error-500 focus:ring-error-500' : ''}`}
                                placeholder="0.00000000"
                                value={output.amount}
                                onChange={(e) => handleOutputChange(index, 'amount', e.target.value)}
                              />
                              {errors[`output_${index}_amount`] && (
                                <p className="form-error">{errors[`output_${index}_amount`]}</p>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Fee Rate */}
                  <div>
                    <label htmlFor="feeRate" className="form-label">
                      Custom Fee Rate (Optional)
                    </label>
                    <input
                      id="feeRate"
                      name="feeRate"
                      type="number"
                      step="0.1"
                      min="0.1"
                      className={`form-input ${errors.feeRate ? 'border-error-300 focus:border-error-500 focus:ring-error-500' : ''}`}
                      placeholder="0.5"
                      value={formData.feeRate}
                      onChange={handleChange}
                    />
                    {errors.feeRate && (
                      <p className="form-error">{errors.feeRate}</p>
                    )}
                    <p className="form-help">
                      Fee rate in satoshis per byte. Leave empty to use default rate.
                    </p>
                  </div>

                  {/* Summary */}
                  <div className="bg-secondary-50 p-4 rounded-fusion">
                    <h4 className="text-sm font-medium text-secondary-900 mb-3">
                      Transaction Summary
                    </h4>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-secondary-600">Total Amount:</span>
                        <span className="ml-2 font-medium text-secondary-900">
                          {totalAmount.toFixed(8)} BSV
                        </span>
                      </div>
                      <div>
                        <span className="text-secondary-600">Outputs:</span>
                        <span className="ml-2 font-medium text-secondary-900">
                          {formData.outputs.length}
                        </span>
                      </div>
                      {feeEstimation && (
                        <>
                          <div>
                            <span className="text-secondary-600">Estimated Fee:</span>
                            <span className="ml-2 font-medium text-secondary-900">
                              {(feeEstimation.estimatedFee / 100000000).toFixed(8)} BSV
                            </span>
                          </div>
                          <div>
                            <span className="text-secondary-600">Transaction Size:</span>
                            <span className="ml-2 font-medium text-secondary-900">
                              ~{feeEstimation.estimatedSize} bytes
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                    {estimationLoading && (
                      <div className="mt-2 flex items-center text-xs text-secondary-500">
                        <LoadingSpinner size="xs" className="mr-2" />
                        Calculating fee estimation...
                      </div>
                    )}
                  </div>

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
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </Dialog>
    </Transition>
  )
}

export default CreateFeeDelegationModal
