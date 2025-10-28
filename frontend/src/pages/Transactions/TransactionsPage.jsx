import React, { useState } from 'react'
import { useQuery } from 'react-query'
import { 
  ClockIcon,
  MagnifyingGlassIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  DocumentDuplicateIcon,
  ArrowTopRightOnSquareIcon,
  FunnelIcon
} from '@heroicons/react/24/outline'
import { blockchainAPI, walletAPI, transactionsAPI } from '../../services/api'
import LoadingSpinner from '../../components/UI/LoadingSpinner'
import toast from 'react-hot-toast'

const TransactionsPage = () => {
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedWallet, setSelectedWallet] = useState('all')
  const [transactionType, setTransactionType] = useState('all')
  const [sortBy, setSortBy] = useState('date')
  const [sortOrder, setSortOrder] = useState('desc')

  // Fetch wallets for filter
  const { data: wallets } = useQuery(
    'wallets',
    walletAPI.getWallets,
    { 
      select: data => {
        return data.data.data.wallets;
      }
    }
  )

  // Fetch transactions with real API calls
  const { data: transactions, isLoading, error } = useQuery(
    ['transactions', selectedWallet, transactionType, sortBy, sortOrder, searchTerm],
    async () => {
      try {
        // Build query parameters
        const params = {
          sortBy,
          sortOrder,
          limit: 100, // Fetch more transactions for client-side filtering
          offset: 0
        }

        // Add search term if provided
        if (searchTerm) {
          params.search = searchTerm
        }

        // Add transaction type filter
        if (transactionType !== 'all') {
          params.type = transactionType
        }

        let response

        // If specific wallet is selected, get wallet transactions
        if (selectedWallet !== 'all') {
          response = await transactionsAPI.getWalletTransactions(selectedWallet, params)
        } else {
          // Otherwise get all user transactions
          response = await transactionsAPI.getUserTransactions(params)
        }

        return response.data
      } catch (error) {
        // If the transactions API endpoints don't exist yet, fall back to wallet-based approach
        if (error.response?.status === 404) {
          // Aggregate transactions from all wallets
          if (!wallets || wallets.length === 0) {
            return { data: { transactions: [], total: 0 } }
          }

          const allTransactions = []
          
          // If specific wallet selected, get only that wallet's transactions
          if (selectedWallet !== 'all') {
            try {
              const response = await walletAPI.getTransactions(selectedWallet, {
                limit: 100,
                offset: 0,
                sortBy,
                sortOrder
              })
              return response.data
            } catch (walletError) {
              console.warn('Wallet transactions endpoint not available:', walletError)
              return { data: { transactions: [], total: 0 } }
            }
          } else {
            // Get transactions from all wallets
            for (const wallet of wallets) {
              try {
                const response = await walletAPI.getTransactions(wallet.id, {
                  limit: 50,
                  offset: 0
                })
                if (response.data?.data?.transactions) {
                  allTransactions.push(...response.data.data.transactions.map(tx => ({
                    ...tx,
                    walletId: wallet.id,
                    walletName: wallet.name
                  })))
                }
              } catch (walletError) {
                console.warn(`Failed to fetch transactions for wallet ${wallet.id}:`, walletError)
              }
            }

            return {
              data: {
                transactions: allTransactions,
                total: allTransactions.length
              }
            }
          }
        }
        throw error
      }
    },
    { 
      enabled: !!wallets,
      refetchInterval: 30000, // Refetch every 30 seconds
      retry: 1,
      staleTime: 10000 // Consider data stale after 10 seconds
    }
  )

  const copyToClipboard = (text, label = 'Text') => {
    navigator.clipboard.writeText(text)
    toast.success(`${label} copied to clipboard`)
  }

  const getStatusBadge = (status, confirmations) => {
    if (status === 'pending' || confirmations === 0) {
      return 'badge-warning'
    } else if (confirmations >= 6) {
      return 'badge-success'
    } else {
      return 'badge-primary'
    }
  }

  const getStatusText = (status, confirmations) => {
    if (status === 'pending' || confirmations === 0) {
      return 'Pending'
    } else if (confirmations >= 6) {
      return 'Confirmed'
    } else {
      return `${confirmations} conf.`
    }
  }

  // Extract transactions from API response
  const transactionsList = transactions?.data?.transactions || []

  const filteredTransactions = transactionsList.filter(tx => {
    // Handle search - check txid, addresses, and other relevant fields
    const matchesSearch = !searchTerm || 
      (tx.txid && tx.txid.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (tx.hash && tx.hash.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (tx.addresses && tx.addresses.some && tx.addresses.some(addr => 
        addr.toLowerCase().includes(searchTerm.toLowerCase())
      )) ||
      (tx.address && tx.address.toLowerCase().includes(searchTerm.toLowerCase()))
    
    // Handle wallet filter
    const matchesWallet = selectedWallet === 'all' || 
      tx.walletId === selectedWallet ||
      tx.wallet_id === selectedWallet

    // Handle transaction type filter
    // Map different possible type formats
    let txType = tx.type
    if (!txType && tx.direction) {
      txType = tx.direction === 'in' ? 'incoming' : 'outgoing'
    }
    if (!txType && tx.value !== undefined) {
      txType = tx.value > 0 ? 'incoming' : 'outgoing'
    }
    
    const matchesType = transactionType === 'all' || 
      txType === transactionType ||
      (transactionType === 'incoming' && (txType === 'in' || txType === 'received')) ||
      (transactionType === 'outgoing' && (txType === 'out' || txType === 'sent'))

    return matchesSearch && matchesWallet && matchesType
  })

  const sortedTransactions = [...filteredTransactions].sort((a, b) => {
    let aValue, bValue

    switch (sortBy) {
      case 'amount':
        aValue = a.amount || a.value || 0
        bValue = b.amount || b.value || 0
        break
      case 'confirmations':
        aValue = a.confirmations || a.confirmations_count || 0
        bValue = b.confirmations || b.confirmations_count || 0
        break
      default: // date
        const aTime = a.timestamp || a.time || a.block_time || a.created_at
        const bTime = b.timestamp || b.time || b.block_time || b.created_at
        aValue = aTime ? new Date(aTime).getTime() : 0
        bValue = bTime ? new Date(bTime).getTime() : 0
    }

    if (sortOrder === 'asc') {
      return aValue - bValue
    } else {
      return bValue - aValue
    }
  })

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <LoadingSpinner size="lg" text="Loading transactions..." />
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <div className="text-error-500 mb-4">
          <ClockIcon className="mx-auto h-12 w-12" />
        </div>
        <h3 className="text-lg font-medium text-secondary-900 mb-2">
          Failed to load transactions
        </h3>
        <p className="text-secondary-500 mb-4">
          {error.response?.data?.error || 'An error occurred while loading transactions'}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-secondary-900">Transactions</h1>
          <p className="text-secondary-600">
            View and manage your transaction history
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="card-body">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            {/* Search */}
            <div className="lg:col-span-2">
              <div className="relative">
                <MagnifyingGlassIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-secondary-400" />
                <input
                  type="text"
                  className="form-input pl-10"
                  placeholder="Search by transaction ID or address..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>

            {/* Wallet Filter */}
            <div>
              <select
                className="form-select"
                value={selectedWallet}
                onChange={(e) => setSelectedWallet(e.target.value)}
              >
                <option value="all">All Wallets</option>
                {wallets?.map((wallet) => (
                  <option key={wallet.id} value={wallet.id}>
                    {wallet.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Type Filter */}
            <div>
              <select
                className="form-select"
                value={transactionType}
                onChange={(e) => setTransactionType(e.target.value)}
              >
                <option value="all">All Types</option>
                <option value="incoming">Incoming</option>
                <option value="outgoing">Outgoing</option>
              </select>
            </div>

            {/* Sort */}
            <div>
              <select
                className="form-select"
                value={`${sortBy}-${sortOrder}`}
                onChange={(e) => {
                  const [field, order] = e.target.value.split('-')
                  setSortBy(field)
                  setSortOrder(order)
                }}
              >
                <option value="date-desc">Newest First</option>
                <option value="date-asc">Oldest First</option>
                <option value="amount-desc">Highest Amount</option>
                <option value="amount-asc">Lowest Amount</option>
                <option value="confirmations-desc">Most Confirmed</option>
                <option value="confirmations-asc">Least Confirmed</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Transactions List */}
      {sortedTransactions.length > 0 ? (
        <div className="card">
          <div className="card-body p-0">
            <div className="overflow-x-auto">
              <table className="table">
                <thead className="table-header">
                  <tr>
                    <th className="table-header-cell">Type</th>
                    <th className="table-header-cell">Transaction ID</th>
                    <th className="table-header-cell">Amount</th>
                    <th className="table-header-cell">Status</th>
                    <th className="table-header-cell">Date</th>
                    <th className="table-header-cell">Actions</th>
                  </tr>
                </thead>
                <tbody className="table-body">
                  {sortedTransactions.map((transaction) => (
                    <TransactionRow
                      key={transaction.id}
                      transaction={transaction}
                      wallets={wallets}
                      onCopy={copyToClipboard}
                      getStatusBadge={getStatusBadge}
                      getStatusText={getStatusText}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <EmptyState 
          hasFilters={searchTerm || selectedWallet !== 'all' || transactionType !== 'all'}
          onClearFilters={() => {
            setSearchTerm('')
            setSelectedWallet('all')
            setTransactionType('all')
          }}
        />
      )}
    </div>
  )
}

const TransactionRow = ({ 
  transaction, 
  wallets, 
  onCopy, 
  getStatusBadge, 
  getStatusText 
}) => {
  // Handle different wallet ID field names
  const walletId = transaction.walletId || transaction.wallet_id
  const wallet = wallets?.find(w => w.id === walletId) || 
                 { name: transaction.walletName || 'Unknown Wallet' }

  // Handle different transaction type field names
  let txType = transaction.type
  if (!txType && transaction.direction) {
    txType = transaction.direction === 'in' ? 'incoming' : 'outgoing'
  }
  if (!txType && transaction.value !== undefined) {
    txType = transaction.value > 0 ? 'incoming' : 'outgoing'
  }

  // Handle different transaction ID field names
  const txid = transaction.txid || transaction.hash || transaction.tx_hash

  // Handle different amount field names
  const amount = Math.abs(transaction.amount || transaction.value || 0)

  // Handle different address field names
  const addresses = transaction.addresses || 
                   (transaction.address ? [transaction.address] : []) ||
                   []

  // Handle different confirmation field names
  const confirmations = transaction.confirmations || transaction.confirmations_count || 0

  // Handle different timestamp field names
  const timestamp = transaction.timestamp || transaction.time || 
                   transaction.block_time || transaction.created_at

  // Handle different fee field names
  const fee = transaction.fee || transaction.fees || 0

  return (
    <tr className="table-row">
      <td className="table-cell">
        <div className="flex items-center space-x-2">
          <div className={`p-2 rounded-fusion ${
            txType === 'incoming' 
              ? 'bg-success-100 text-success-600' 
              : 'bg-error-100 text-error-600'
          }`}>
            {txType === 'incoming' ? (
              <ArrowDownIcon className="h-4 w-4" />
            ) : (
              <ArrowUpIcon className="h-4 w-4" />
            )}
          </div>
          <div>
            <p className="text-sm font-medium text-secondary-900 capitalize">
              {txType || 'Unknown'}
            </p>
            <p className="text-xs text-secondary-500">
              {wallet?.name || 'Unknown Wallet'}
            </p>
          </div>
        </div>
      </td>
      <td className="table-cell">
        <div className="flex items-center space-x-2">
          <div>
            <p className="font-mono text-sm text-secondary-900">
              {txid ? `${txid.substring(0, 16)}...` : 'N/A'}
            </p>
            <p className="text-xs text-secondary-500">
              {addresses.length > 0 ? `${addresses[0].substring(0, 16)}...` : 'N/A'}
            </p>
          </div>
        </div>
      </td>
      <td className="table-cell">
        <div>
          <p className="text-sm font-medium text-secondary-900">
            {txType === 'incoming' ? '+' : '-'}
            {(amount / 100000000).toFixed(8)} BSV
          </p>
          <p className="text-xs text-secondary-500">
            {amount.toLocaleString()} sats
          </p>
          {fee > 0 && (
            <p className="text-xs text-secondary-400">
              Fee: {(fee / 100000000).toFixed(8)} BSV
            </p>
          )}
        </div>
      </td>
      <td className="table-cell">
        <span className={`badge ${getStatusBadge(transaction.status, confirmations)}`}>
          {getStatusText(transaction.status, confirmations)}
        </span>
      </td>
      <td className="table-cell">
        <div>
          <p className="text-sm text-secondary-900">
            {timestamp ? new Date(timestamp).toLocaleDateString() : 'N/A'}
          </p>
          <p className="text-xs text-secondary-500">
            {timestamp ? new Date(timestamp).toLocaleTimeString() : 'N/A'}
          </p>
        </div>
      </td>
      <td className="table-cell">
        <div className="flex items-center space-x-2">
          <button
            onClick={() => onCopy(txid || '', 'Transaction ID')}
            className="p-1 text-secondary-400 hover:text-secondary-600 transition-colors"
            title="Copy Transaction ID"
            disabled={!txid}
          >
            <DocumentDuplicateIcon className="h-4 w-4" />
          </button>
          {txid && (
            <a
              href={`https://whatsonchain.com/tx/${txid}`}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1 text-secondary-400 hover:text-secondary-600 transition-colors"
              title="View on WhatsOnChain"
            >
              <ArrowTopRightOnSquareIcon className="h-4 w-4" />
            </a>
          )}
        </div>
      </td>
    </tr>
  )
}

const EmptyState = ({ hasFilters, onClearFilters }) => (
  <div className="text-center py-12">
    <ClockIcon className="mx-auto h-12 w-12 text-secondary-400" />
    <h3 className="mt-2 text-sm font-medium text-secondary-900">
      {hasFilters ? 'No transactions match your filters' : 'No transactions found'}
    </h3>
    <p className="mt-1 text-sm text-secondary-500">
      {hasFilters 
        ? 'Try adjusting your search criteria or filters.'
        : 'Your transaction history will appear here once you start using your wallets.'
      }
    </p>
    {hasFilters && (
      <div className="mt-6">
        <button onClick={onClearFilters} className="btn-outline">
          <FunnelIcon className="h-4 w-4 mr-2" />
          Clear Filters
        </button>
      </div>
    )}
  </div>
)

export default TransactionsPage
