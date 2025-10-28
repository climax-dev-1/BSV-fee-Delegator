import React, { useState, Fragment } from 'react'
import { Dialog, Transition, Tab } from '@headlessui/react'
import { XMarkIcon, DocumentArrowDownIcon, EyeIcon, EyeSlashIcon, KeyIcon } from '@heroicons/react/24/outline'
import { useMutation } from 'react-query'
import { walletAPI } from '../../services/api'
import LoadingSpinner from '../UI/LoadingSpinner'
import toast from 'react-hot-toast'

const ImportWalletModal = ({ isOpen, onClose, onSuccess }) => {
  const [importType, setImportType] = useState('mnemonic') // 'mnemonic' or 'xprv'
  const [formData, setFormData] = useState({
    name: '',
    mnemonic: '',
    passphrase: '',
    xprv: ''
  })
  const [errors, setErrors] = useState({})
  const [showMnemonic, setShowMnemonic] = useState(false)
  const [showPassphrase, setShowPassphrase] = useState(false)
  const [showXprv, setShowXprv] = useState(false)

  const importWalletMutation = useMutation(
    (data) => {
      if (importType === 'xprv') {
        return walletAPI.importWalletFromXprv(data)
      } else {
        return walletAPI.importWallet(data)
      }
    },
    {
      onSuccess: (data) => {
        const message = importType === 'xprv' 
          ? 'Wallet imported from xprv successfully!' 
          : 'Wallet imported successfully!'
        toast.success(message)
        onSuccess(data.data.wallet)
        handleClose()
      },
      onError: (error) => {
        const errorMessage = error.response?.data?.error || 'Failed to import wallet'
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

    if (importType === 'mnemonic') {
      if (!formData.mnemonic.trim()) {
        newErrors.mnemonic = 'Recovery phrase is required'
      } else {
        const words = formData.mnemonic.trim().split(/\s+/)
        if (words.length !== 12 && words.length !== 24) {
          newErrors.mnemonic = 'Recovery phrase must be 12 or 24 words'
        }
      }
    } else if (importType === 'xprv') {
      if (!formData.xprv.trim()) {
        newErrors.xprv = 'Extended private key (xprv) is required'
      } else if (!formData.xprv.trim().startsWith('xprv')) {
        newErrors.xprv = 'Invalid xprv format. Must start with "xprv"'
      }
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    
    if (!validateForm()) return

    if (importType === 'xprv') {
      importWalletMutation.mutate({
        name: formData.name.trim(),
        xprv: formData.xprv.trim()
      })
    } else {
      importWalletMutation.mutate({
        name: formData.name.trim(),
        mnemonic: formData.mnemonic.trim(),
        passphrase: formData.passphrase || undefined
      })
    }
  }

  const handleClose = () => {
    setFormData({ name: '', mnemonic: '', passphrase: '', xprv: '' })
    setErrors({})
    setShowMnemonic(false)
    setShowPassphrase(false)
    setShowXprv(false)
    setImportType('mnemonic')
    onClose()
  }

  const handleMnemonicPaste = (e) => {
    // Clean up pasted mnemonic
    const paste = e.clipboardData.getData('text')
    const cleanedMnemonic = paste
      .toLowerCase()
      .replace(/[^\w\s]/g, '') // Remove special characters
      .replace(/\s+/g, ' ') // Replace multiple spaces with single space
      .trim()
    
    setFormData(prev => ({
      ...prev,
      mnemonic: cleanedMnemonic
    }))
    
    // Clear mnemonic error if it exists
    if (errors.mnemonic) {
      setErrors(prev => ({
        ...prev,
        mnemonic: ''
      }))
    }
  }

  const getMnemonicWordCount = () => {
    const words = formData.mnemonic.trim().split(/\s+/).filter(word => word.length > 0)
    return words.length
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
              <Dialog.Panel className="w-full max-w-lg transform overflow-hidden rounded-fusion bg-white p-6 text-left align-middle shadow-fusion-xl transition-all">
                {/* Header */}
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center space-x-3">
                    <div className="h-10 w-10 bg-accent-100 rounded-fusion flex items-center justify-center">
                      <DocumentArrowDownIcon className="h-5 w-5 text-accent-600" />
                    </div>
                    <div>
                      <Dialog.Title className="text-lg font-semibold text-secondary-900">
                        Import Wallet
                      </Dialog.Title>
                      <p className="text-sm text-secondary-600">
                        Restore a wallet from recovery phrase or extended private key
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

                {/* Import Type Tabs */}
                <Tab.Group selectedIndex={importType === 'mnemonic' ? 0 : 1} onChange={(index) => setImportType(index === 0 ? 'mnemonic' : 'xprv')}>
                  <Tab.List className="flex space-x-1 rounded-fusion bg-secondary-100 p-1 mb-6">
                    <Tab className={({ selected }) =>
                      `w-full rounded-md py-2.5 text-sm font-medium leading-5 transition-all ${
                        selected
                          ? 'bg-white text-primary-700 shadow'
                          : 'text-secondary-600 hover:bg-white/[0.12] hover:text-secondary-900'
                      }`
                    }>
                      <div className="flex items-center justify-center space-x-2">
                        <DocumentArrowDownIcon className="h-4 w-4" />
                        <span>Recovery Phrase</span>
                      </div>
                    </Tab>
                    <Tab className={({ selected }) =>
                      `w-full rounded-md py-2.5 text-sm font-medium leading-5 transition-all ${
                        selected
                          ? 'bg-white text-primary-700 shadow'
                          : 'text-secondary-600 hover:bg-white/[0.12] hover:text-secondary-900'
                      }`
                    }>
                      <div className="flex items-center justify-center space-x-2">
                        <KeyIcon className="h-4 w-4" />
                        <span>Extended Private Key</span>
                      </div>
                    </Tab>
                  </Tab.List>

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
                    </div>

                    <Tab.Panels>
                      {/* Mnemonic Import Panel */}
                      <Tab.Panel>
                        {/* Recovery Phrase */}
                        <div>
                          <label htmlFor="mnemonic" className="form-label">
                            Recovery Phrase *
                          </label>
                          <div className="relative">
                            <textarea
                              id="mnemonic"
                              name="mnemonic"
                              rows={4}
                              required={importType === 'mnemonic'}
                              className={`form-textarea pr-10 ${errors.mnemonic ? 'border-error-300 focus:border-error-500 focus:ring-error-500' : ''}`}
                              placeholder="Enter your 12 or 24 word recovery phrase..."
                              value={formData.mnemonic}
                              onChange={handleChange}
                              onPaste={handleMnemonicPaste}
                            />
                            <button
                              type="button"
                              className="absolute top-3 right-3 p-1 text-secondary-400 hover:text-secondary-600"
                              onClick={() => setShowMnemonic(!showMnemonic)}
                            >
                              {showMnemonic ? (
                                <EyeSlashIcon className="h-4 w-4" />
                              ) : (
                                <EyeIcon className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                          
                          {/* Word count indicator */}
                          <div className="flex items-center justify-between mt-1">
                            <div>
                              {errors.mnemonic && (
                                <p className="form-error">{errors.mnemonic}</p>
                              )}
                            </div>
                            <div className="text-xs text-secondary-500">
                              {getMnemonicWordCount()} words
                            </div>
                          </div>
                          
                          <p className="form-help">
                            Enter your BIP39 recovery phrase (12 or 24 words)
                          </p>
                        </div>

                        {/* Passphrase */}
                        <div>
                          <label htmlFor="passphrase" className="form-label">
                            Passphrase (Optional)
                          </label>
                          <div className="relative">
                            <input
                              id="passphrase"
                              name="passphrase"
                              type={showPassphrase ? 'text' : 'password'}
                              className="form-input pr-10"
                              placeholder="Enter passphrase if used during wallet creation"
                              value={formData.passphrase}
                              onChange={handleChange}
                            />
                            <button
                              type="button"
                              className="absolute inset-y-0 right-0 pr-3 flex items-center"
                              onClick={() => setShowPassphrase(!showPassphrase)}
                            >
                              {showPassphrase ? (
                                <EyeSlashIcon className="h-4 w-4 text-secondary-400" />
                              ) : (
                                <EyeIcon className="h-4 w-4 text-secondary-400" />
                              )}
                            </button>
                          </div>
                          <p className="form-help">
                            Only enter if you used a passphrase when creating the original wallet
                          </p>
                        </div>
                      </Tab.Panel>

                      {/* XPRV Import Panel */}
                      <Tab.Panel>
                        {/* Extended Private Key */}
                        <div>
                          <label htmlFor="xprv" className="form-label">
                            Extended Private Key (xprv) *
                          </label>
                          <div className="relative">
                            <textarea
                              id="xprv"
                              name="xprv"
                              rows={3}
                              required={importType === 'xprv'}
                              className={`form-textarea pr-10 font-mono text-sm ${errors.xprv ? 'border-error-300 focus:border-error-500 focus:ring-error-500' : ''}`}
                              placeholder="Enter your extended private key (starts with xprv...)..."
                              value={formData.xprv}
                              onChange={handleChange}
                              style={{ filter: showXprv ? 'none' : 'blur(4px)' }}
                            />
                            <button
                              type="button"
                              className="absolute top-3 right-3 p-1 text-secondary-400 hover:text-secondary-600"
                              onClick={() => setShowXprv(!showXprv)}
                            >
                              {showXprv ? (
                                <EyeSlashIcon className="h-4 w-4" />
                              ) : (
                                <EyeIcon className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                          
                          {errors.xprv && (
                            <p className="form-error">{errors.xprv}</p>
                          )}
                          
                          <p className="form-help">
                            Enter your extended private key. This should start with "xprv" and contain the master private key for your wallet.
                          </p>
                        </div>
                      </Tab.Panel>
                    </Tab.Panels>

                    {/* Security Warning */}
                    <div className="alert-warning">
                      <h4 className="font-medium mb-2">Security Warning</h4>
                      <ul className="text-sm space-y-1">
                        <li>• Never share your {importType === 'xprv' ? 'extended private key' : 'recovery phrase'} with anyone</li>
                        <li>• Make sure you're on a secure, private connection</li>
                        <li>• This will scan the blockchain for existing transactions</li>
                        <li>• Import may take a few moments to complete</li>
                      </ul>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center justify-end space-x-3 pt-4">
                      <button
                        type="button"
                        onClick={handleClose}
                        className="btn-outline"
                        disabled={importWalletMutation.isLoading}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="btn-primary"
                        disabled={importWalletMutation.isLoading}
                      >
                        {importWalletMutation.isLoading ? (
                          <>
                            <LoadingSpinner size="sm" color="white" className="mr-2" />
                            Importing...
                          </>
                        ) : (
                          `Import from ${importType === 'xprv' ? 'xprv' : 'Recovery Phrase'}`
                        )}
                      </button>
                    </div>
                  </form>
                </Tab.Group>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </Dialog>
    </Transition>
  )
}

export default ImportWalletModal
