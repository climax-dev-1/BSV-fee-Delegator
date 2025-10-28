import React from 'react'
import { Link } from 'react-router-dom'
import { 
  WalletIcon, 
  EyeIcon,
  ArrowPathIcon,
  TrashIcon,
  DocumentDuplicateIcon,
  BanknotesIcon
} from '@heroicons/react/24/outline'

const WalletCard = ({ wallet, onUpdateBalance, onDelete, onCopy, isUpdatingBalance }) => {
  const formatBalance = (balance) => {
    return (balance / 100000000).toFixed(8) // Convert satoshis to BSV
  }

  const truncateAddress = (address) => {
    if (!address) return 'No addresses'
    return `${address.slice(0, 6)}...${address.slice(-6)}`
  }

  const getMainAddress = () => {
    return wallet.addresses && wallet.addresses.length > 0 
      ? wallet.addresses[0].address 
      : null
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-secondary-200 hover:shadow-md transition-shadow">
      <div className="p-6">
        {/* Header */}
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center">
            <div className="p-2 bg-primary-100 rounded-lg">
              <WalletIcon className="h-6 w-6 text-primary-600" />
            </div>
            <div className="ml-3">
              <h3 className="text-lg font-semibold text-secondary-900">
                {wallet.name}
              </h3>
              <p className="text-sm text-secondary-500">
                {wallet.type} Wallet
              </p>
            </div>
          </div>
          
          <Link
            to={`/wallets/${wallet.id}`}
            className="p-2 text-secondary-400 hover:text-primary-600 transition-colors"
          >
            <EyeIcon className="h-5 w-5" />
          </Link>
        </div>

        {/* Balance */}
        <div className="mb-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-secondary-500">Balance</span>
            <button
              onClick={() => onUpdateBalance(wallet.id)}
              disabled={isUpdatingBalance}
              className="p-1 text-secondary-400 hover:text-primary-600 transition-colors disabled:opacity-50"
            >
              <ArrowPathIcon className={`h-4 w-4 ${isUpdatingBalance ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <div className="flex items-center mt-1">
            <BanknotesIcon className="h-5 w-5 text-secondary-400 mr-2" />
            <span className="text-2xl font-bold text-secondary-900">
              {formatBalance(wallet.balance)}
            </span>
            <span className="text-sm text-secondary-500 ml-1">BSV</span>
          </div>
          {wallet.unconfirmedBalance > 0 && (
            <p className="text-sm text-amber-600 mt-1">
              +{formatBalance(wallet.unconfirmedBalance)} BSV pending
            </p>
          )}
        </div>

        {/* Main Address */}
        <div className="mb-4">
          <p className="text-sm text-secondary-500 mb-1">Main Address</p>
          {getMainAddress() ? (
            <div className="flex items-center justify-between bg-secondary-50 rounded-lg p-2">
              <span className="text-sm font-mono text-secondary-700">
                {truncateAddress(getMainAddress())}
              </span>
              <button
                onClick={() => onCopy(getMainAddress())}
                className="p-1 text-secondary-400 hover:text-primary-600 transition-colors"
              >
                <DocumentDuplicateIcon className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <p className="text-sm text-secondary-400 italic">No addresses generated</p>
          )}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-4 mb-4 text-sm">
          <div>
            <p className="text-secondary-500">Addresses</p>
            <p className="font-semibold text-secondary-900">
              {wallet.addresses ? wallet.addresses.length : 0}
            </p>
          </div>
          <div>
            <p className="text-secondary-500">Created</p>
            <p className="font-semibold text-secondary-900">
              {new Date(wallet.createdAt).toLocaleDateString()}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between pt-4 border-t border-secondary-100">
          <Link
            to={`/wallets/${wallet.id}`}
            className="btn-outline btn-sm"
          >
            View Details
          </Link>
          
          <button
            onClick={() => onDelete(wallet.id, wallet.name)}
            className="p-2 text-error-400 hover:text-error-600 transition-colors"
          >
            <TrashIcon className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

export default WalletCard
