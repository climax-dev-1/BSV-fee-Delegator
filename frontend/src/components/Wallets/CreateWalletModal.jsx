import React, { useState, Fragment } from 'react'
import { Dialog, Transition } from '@headlessui/react'
import { XMarkIcon, WalletIcon } from '@heroicons/react/24/outline'
import { useMutation } from 'react-query'
import { walletAPI } from '../../services/api'
import LoadingSpinner from '../UI/LoadingSpinner'
import toast from 'react-hot-toast'

const CreateWalletModal = ({ isOpen, onClose, onSuccess }) => {
  const [formData, setFormData] = useState({
    name: '',
    passphrase: ''
  })
  const [errors, setErrors] = useState({})

  const createWalletMutation = useMutation(
    walletAPI.createWallet,
    {
      onSuccess: (data) => {
        toast.success('Wallet created successfully!')
        onSuccess(data.data.wallet)
        handleClose()
      },
      onError: (error) => {
        const errorMessage = error.response?.data?.error || 'Failed to create wallet'
        toast.error(errorMessage)
        setErrors({ general: errorMessage })
      }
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

  const validateForm = () => {
    const newErrors = {}

    if (!formData.name.trim()) {
      newErrors.name = 'Wallet name is required'
    } else if (formData.name.trim().length < 3) {
      newErrors.name = 'Wallet name must be at least 3 characters'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    
    if (!validateForm()) return

    createWalletMutation.mutate({
      name: formData.name.trim(),
      passphrase: formData.passphrase || undefined
    })
  }

  const handleClose = () => {
    setFormData({ name: '', passphrase: '' })
    setErrors({})
    onClose()
  }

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
              <Dialog.Panel className="w-full max-w-md transform overflow-hidden rounded-fusion bg-white p-6 text-left align-middle shadow-fusion-xl transition-all">
                {/* Header */}
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center space-x-3">
                    <div className="h-10 w-10 bg-primary-100 rounded-fusion flex items-center justify-center">
                      <WalletIcon className="h-5 w-5 text-primary-600" />
                    </div>
                    <div>
                      <Dialog.Title className="text-lg font-semibold text-secondary-900">
                        Create New Wallet
                      </Dialog.Title>
                      <p className="text-sm text-secondary-600">
                        Generate a new HD wallet with BIP32 support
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
                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* General Error */}
                  {errors.general && (
                    <div className="alert-error">
                      {errors.general}
                    </div>
                  )}

                  {/* Wallet Name */}
                  <div>
                    <label htmlFor="name" className="form-label">
                      Wallet Name *
                    </label>
                    <input
                      id="name"
                      name="name"
                      type="text"
                      required
                      className={`form-input ${errors.name ? 'border-error-300 focus:border-error-500 focus:ring-error-500' : ''}`}
                      placeholder="Enter wallet name"
                      value={formData.name}
                      onChange={handleChange}
                    />
                    {errors.name && (
                      <p className="form-error">{errors.name}</p>
                    )}
                    <p className="form-help">
                      Choose a descriptive name for your wallet
                    </p>
                  </div>

                  {/* Passphrase */}
                  <div>
                    <label htmlFor="passphrase" className="form-label">
                      Passphrase (Optional)
                    </label>
                    <input
                      id="passphrase"
                      name="passphrase"
                      type="password"
                      className="form-input"
                      placeholder="Enter passphrase for additional security"
                      value={formData.passphrase}
                      onChange={handleChange}
                    />
                    <p className="form-help">
                      An optional passphrase for additional security (BIP39)
                    </p>
                  </div>

                  {/* Security Notice */}
                  <div className="alert-info">
                    <h4 className="font-medium mb-2">Important Security Notice</h4>
                    <ul className="text-sm space-y-1">
                      <li>• Your wallet will generate a 24-word recovery phrase</li>
                      <li>• Store this phrase securely - it's the only way to recover your wallet</li>
                      <li>• Never share your recovery phrase with anyone</li>
                      <li>• Consider using a hardware wallet for large amounts</li>
                    </ul>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-end space-x-3 pt-4">
                    <button
                      type="button"
                      onClick={handleClose}
                      className="btn-outline"
                      disabled={createWalletMutation.isLoading}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="btn-primary"
                      disabled={createWalletMutation.isLoading}
                    >
                      {createWalletMutation.isLoading ? (
                        <>
                          <LoadingSpinner size="sm" color="white" className="mr-2" />
                          Creating...
                        </>
                      ) : (
                        'Create Wallet'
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

export default CreateWalletModal
