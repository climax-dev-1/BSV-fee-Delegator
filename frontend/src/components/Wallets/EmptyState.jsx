import React from 'react'
import { WalletIcon, PlusIcon, ArrowDownTrayIcon } from '@heroicons/react/24/outline'

const EmptyState = ({ onCreateWallet, onImportWallet }) => {
  return (
    <div className="text-center py-12">
      <div className="mx-auto w-24 h-24 bg-secondary-100 rounded-full flex items-center justify-center mb-6">
        <WalletIcon className="h-12 w-12 text-secondary-400" />
      </div>
      
      <h3 className="text-xl font-semibold text-secondary-900 mb-2">
        No wallets found
      </h3>
      
      <p className="text-secondary-500 mb-8 max-w-md mx-auto">
        Get started by creating a new HD wallet or importing an existing one from a mnemonic phrase.
      </p>
      
      <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
        <button
          onClick={onCreateWallet}
          className="btn-primary flex items-center"
        >
          <PlusIcon className="h-5 w-5 mr-2" />
          Create New Wallet
        </button>
        
        <button
          onClick={onImportWallet}
          className="btn-outline flex items-center"
        >
          <ArrowDownTrayIcon className="h-5 w-5 mr-2" />
          Import Wallet
        </button>
      </div>
      
      <div className="mt-8 text-sm text-secondary-400">
        <p>HD wallets use BIP32/BIP44 standards for secure key derivation</p>
      </div>
    </div>
  )
}

export default EmptyState
