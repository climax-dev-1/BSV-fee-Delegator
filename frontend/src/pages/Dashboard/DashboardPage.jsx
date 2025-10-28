import React from 'react'
import { useQuery } from 'react-query'
import { Link } from 'react-router-dom'
import { 
  WalletIcon,
  CurrencyDollarIcon,
  ArrowsRightLeftIcon,
  ClockIcon,
  ChartBarIcon,
  PlusIcon,
  ArrowTrendingUpIcon,
  ArrowTrendingDownIcon,
  CubeIcon
} from '@heroicons/react/24/outline'
import { walletAPI, feeDelegationAPI, utxoFanoutAPI, utxoPoolAPI, blockchainAPI } from '../../services/api'
import { useAuthStore } from '../../stores/authStore'
import LoadingSpinner from '../../components/UI/LoadingSpinner'

const DashboardPage = () => {
  const { user } = useAuthStore()

  // Fetch dashboard data
  const { data: wallets, isLoading: walletsLoading } = useQuery(
    'wallets',
    walletAPI.getWallets,
    { select: data => data.data.data.wallets }
  )

  const { data: feeDelegationStats, isLoading: feeStatsLoading } = useQuery(
    'fee-delegation-stats',
    feeDelegationAPI.getStats,
    { select: data => data.data.data.stats }
  )

  const { data: fanoutStats, isLoading: fanoutStatsLoading } = useQuery(
    'fanout-stats',
    utxoFanoutAPI.getStats,
    { select: data => data.data.data.stats }
  )

  const { data: chainInfo, isLoading: chainLoading } = useQuery(
    'chain-info',
    blockchainAPI.getChainInfo,
    { 
      select: data => data.data.data.chainInfo,
      refetchInterval: 30000 // Refetch every 30 seconds
    }
  )

  const { data: poolStats, isLoading: poolStatsLoading } = useQuery(
    'utxo-pool-stats',
    utxoPoolAPI.getStats,
    { 
      select: data => data.data.stats,
      refetchInterval: 30000 // Refetch every 30 seconds
    }
  )

  // Calculate totals
  const totalBalance = wallets?.reduce((sum, wallet) => sum + (wallet.balance || 0), 0) || 0
  const totalWallets = wallets?.length || 0
  const activeWallets = wallets?.filter(wallet => wallet.balance > 0).length || 0

  const stats = [
    {
      name: 'Total Balance',
      value: `${(totalBalance / 100000000).toFixed(8)} BSV`,
      subValue: `${totalBalance} satoshis`,
      icon: WalletIcon,
      color: 'primary',
      trend: { value: '+12.5%', positive: true }
    },
    {
      name: 'Active Wallets',
      value: activeWallets,
      subValue: `of ${totalWallets} total`,
      icon: ChartBarIcon,
      color: 'success',
      trend: { value: '+2', positive: true }
    },
    {
      name: 'Fee Delegations',
      value: feeDelegationStats?.totalRequests || 0,
      subValue: `${feeDelegationStats?.completedRequests || 0} completed`,
      icon: CurrencyDollarIcon,
      color: 'warning',
      trend: { value: '+5', positive: true }
    },
    {
      name: 'UTXO Fanouts',
      value: fanoutStats?.totalFanoutRequests || 0,
      subValue: `${fanoutStats?.totalUTXOsCreated || 0} UTXOs created`,
      icon: ArrowsRightLeftIcon,
      color: 'accent',
      trend: { value: '+3', positive: true }
    },
    {
      name: 'UTXO Pool',
      value: poolStats?.totalUTXOs || 0,
      subValue: `${((poolStats?.totalAmount || 0) / 100000000).toFixed(8)} BSV`,
      icon: CubeIcon,
      color: 'success',
      trend: { value: `${poolStats?.availableUTXOs || 0} available`, positive: true }
    }
  ]

  const quickActions = [
    {
      name: 'Create Wallet',
      description: 'Generate a new HD wallet',
      href: '/wallets?action=create',
      icon: WalletIcon,
      color: 'primary'
    },
    {
      name: 'Fee Delegation',
      description: 'Delegate transaction fees',
      href: '/fee-delegation',
      icon: CurrencyDollarIcon,
      color: 'warning'
    },
    {
      name: 'UTXO Fanout',
      description: 'Create multiple UTXOs',
      href: '/utxo-fanout',
      icon: ArrowsRightLeftIcon,
      color: 'accent'
    },
    {
      name: 'View Transactions',
      description: 'Browse transaction history',
      href: '/transactions',
      icon: ClockIcon,
      color: 'secondary'
    }
  ]

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-secondary-900">
            Welcome back, {user?.firstName}!
          </h1>
          <p className="text-secondary-600">
            Here's what's happening with your BSV platform today.
          </p>
        </div>
        <div className="flex items-center space-x-3">
          <div className="text-right">
            <p className="text-sm text-secondary-500">Block Height</p>
            <p className="text-lg font-semibold text-secondary-900">
              {chainLoading ? (
                <LoadingSpinner size="sm" />
              ) : (
                chainInfo?.blocks || 'N/A'
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat) => (
          <div key={stat.name} className="card card-hover">
            <div className="card-body">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-secondary-600">
                    {stat.name}
                  </p>
                  <p className="text-2xl font-bold text-secondary-900">
                    {stat.value}
                  </p>
                  <p className="text-xs text-secondary-500">
                    {stat.subValue}
                  </p>
                </div>
                <div className={`p-3 rounded-fusion bg-${stat.color}-100`}>
                  <stat.icon className={`h-6 w-6 text-${stat.color}-600`} />
                </div>
              </div>
              {stat.trend && (
                <div className="mt-4 flex items-center">
                  {stat.trend.positive ? (
                    <ArrowTrendingUpIcon className="h-4 w-4 text-success-500 mr-1" />
                  ) : (
                    <ArrowTrendingDownIcon className="h-4 w-4 text-error-500 mr-1" />
                  )}
                  <span className={`text-sm font-medium ${
                    stat.trend.positive ? 'text-success-600' : 'text-error-600'
                  }`}>
                    {stat.trend.value}
                  </span>
                  <span className="text-sm text-secondary-500 ml-1">
                    vs last month
                  </span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Quick Actions */}
      <div className="card">
        <div className="card-header">
          <h2 className="text-lg font-semibold text-secondary-900">
            Quick Actions
          </h2>
          <p className="text-sm text-secondary-600">
            Common tasks and operations
          </p>
        </div>
        <div className="card-body">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {quickActions.map((action) => (
              <Link
                key={action.name}
                to={action.href}
                className="group p-4 border border-secondary-200 rounded-fusion hover:border-primary-300 hover:shadow-fusion transition-all duration-200"
              >
                <div className="flex items-center space-x-3">
                  <div className={`p-2 rounded-lg bg-${action.color}-100 group-hover:bg-${action.color}-200 transition-colors duration-200`}>
                    <action.icon className={`h-5 w-5 text-${action.color}-600`} />
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-secondary-900 group-hover:text-primary-700">
                      {action.name}
                    </h3>
                    <p className="text-xs text-secondary-500">
                      {action.description}
                    </p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Activity & Wallets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Wallets */}
        <div className="card">
          <div className="card-header flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-secondary-900">
                Recent Wallets
              </h2>
              <p className="text-sm text-secondary-600">
                Your most recently created wallets
              </p>
            </div>
            <Link
              to="/wallets"
              className="text-sm text-primary-600 hover:text-primary-700 font-medium"
            >
              View all
            </Link>
          </div>
          <div className="card-body">
            {walletsLoading ? (
              <div className="flex justify-center py-8">
                <LoadingSpinner />
              </div>
            ) : wallets && wallets.length > 0 ? (
              <div className="space-y-4">
                {wallets.slice(0, 3).map((wallet) => (
                  <div key={wallet.id} className="flex items-center justify-between p-3 bg-secondary-50 rounded-fusion">
                    <div className="flex items-center space-x-3">
                      <div className="h-10 w-10 bg-primary-100 rounded-fusion flex items-center justify-center">
                        <WalletIcon className="h-5 w-5 text-primary-600" />
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-secondary-900">
                          {wallet.name}
                        </h3>
                        <p className="text-xs text-secondary-500">
                          {wallet.addresses?.length || 0} addresses
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium text-secondary-900">
                        {(wallet.balance / 100000000).toFixed(8)} BSV
                      </p>
                      <p className="text-xs text-secondary-500">
                        {wallet.balance} sats
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <WalletIcon className="mx-auto h-12 w-12 text-secondary-400" />
                <h3 className="mt-2 text-sm font-medium text-secondary-900">
                  No wallets yet
                </h3>
                <p className="mt-1 text-sm text-secondary-500">
                  Create your first wallet to get started.
                </p>
                <div className="mt-6">
                  <Link
                    to="/wallets?action=create"
                    className="btn-primary btn-sm"
                  >
                    <PlusIcon className="h-4 w-4 mr-2" />
                    Create Wallet
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Network Status */}
        <div className="card">
          <div className="card-header">
            <h2 className="text-lg font-semibold text-secondary-900">
              Network Status
            </h2>
            <p className="text-sm text-secondary-600">
              BSV blockchain information
            </p>
          </div>
          <div className="card-body">
            {chainLoading ? (
              <div className="flex justify-center py-8">
                <LoadingSpinner />
              </div>
            ) : chainInfo ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-secondary-600">Block Height</span>
                  <span className="text-sm font-medium text-secondary-900">
                    {chainInfo.blocks}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-secondary-600">Network</span>
                  <span className="badge badge-success">
                    {chainInfo.chain || 'BSV'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-secondary-600">Difficulty</span>
                  <span className="text-sm font-medium text-secondary-900">
                    {chainInfo.difficulty?.toExponential(2)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-secondary-600">Hash Rate</span>
                  <span className="text-sm font-medium text-secondary-900">
                    {chainInfo.networkhashps ? 
                      `${(chainInfo.networkhashps / 1e18).toFixed(2)} EH/s` : 
                      'N/A'
                    }
                  </span>
                </div>
              </div>
            ) : (
              <div className="text-center py-8">
                <p className="text-sm text-secondary-500">
                  Unable to load network information
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default DashboardPage
