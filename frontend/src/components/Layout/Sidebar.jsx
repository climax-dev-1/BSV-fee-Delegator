import React, { Fragment } from 'react'
import { Dialog, Transition } from '@headlessui/react'
import { NavLink, useLocation } from 'react-router-dom'
import { 
  XMarkIcon,
  HomeIcon,
  WalletIcon,
  CurrencyDollarIcon,
  ArrowsRightLeftIcon,
  ClockIcon,
  Cog6ToothIcon,
  UserIcon,
  ChartBarIcon,
  DocumentTextIcon,
  CubeIcon
} from '@heroicons/react/24/outline'
import { clsx } from 'clsx'

const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: HomeIcon },
  { name: 'Wallets', href: '/wallets', icon: WalletIcon },
  { name: 'Fee Delegation', href: '/fee-delegation', icon: CurrencyDollarIcon },
  { name: 'UTXO Fanout', href: '/utxo-fanout', icon: ArrowsRightLeftIcon },
  { name: 'UTXO Pool', href: '/utxo-pool', icon: CubeIcon },
  { name: 'Transactions', href: '/transactions', icon: ClockIcon },
]

const secondaryNavigation = [
  { name: 'API Docs', href: '/api-docs', icon: DocumentTextIcon },
  { name: 'Profile', href: '/profile', icon: UserIcon },
  { name: 'Settings', href: '/settings', icon: Cog6ToothIcon },
]

const Sidebar = ({ isOpen, onClose }) => {
  const location = useLocation()

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-secondary-200">
        <div className="flex items-center">
          <div className="h-8 w-8 bg-gradient-to-r from-primary-600 to-primary-700 rounded-lg flex items-center justify-center">
            <span className="text-white font-bold text-sm">BSV</span>
          </div>
          <div className="ml-3">
            <h1 className="text-lg font-semibold text-secondary-900">
              BSV Platform
            </h1>
          </div>
        </div>
        {/* Close button for mobile */}
        <button
          type="button"
          className="md:hidden p-2 rounded-md text-secondary-600 hover:text-secondary-900 hover:bg-secondary-100"
          onClick={onClose}
        >
          <XMarkIcon className="h-6 w-6" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
        {/* Primary navigation */}
        <div className="space-y-1">
          {navigation.map((item) => {
            const isActive = location.pathname === item.href || 
              (item.href !== '/dashboard' && location.pathname.startsWith(item.href))
            
            return (
              <NavLink
                key={item.name}
                to={item.href}
                onClick={onClose}
                className={clsx(
                  'group flex items-center px-3 py-2 text-sm font-medium rounded-fusion transition-colors duration-200',
                  isActive
                    ? 'bg-primary-100 text-primary-700 border-r-2 border-primary-600'
                    : 'text-secondary-600 hover:text-secondary-900 hover:bg-secondary-100'
                )}
              >
                <item.icon
                  className={clsx(
                    'mr-3 h-5 w-5 flex-shrink-0',
                    isActive ? 'text-primary-600' : 'text-secondary-400 group-hover:text-secondary-600'
                  )}
                />
                {item.name}
              </NavLink>
            )
          })}
        </div>

        {/* Divider */}
        <div className="border-t border-secondary-200 my-6"></div>

        {/* Secondary navigation */}
        <div className="space-y-1">
          <h3 className="px-3 text-xs font-semibold text-secondary-500 uppercase tracking-wider">
            Account
          </h3>
          {secondaryNavigation.map((item) => {
            const isActive = location.pathname === item.href
            
            return (
              <NavLink
                key={item.name}
                to={item.href}
                onClick={onClose}
                className={clsx(
                  'group flex items-center px-3 py-2 text-sm font-medium rounded-fusion transition-colors duration-200',
                  isActive
                    ? 'bg-primary-100 text-primary-700'
                    : 'text-secondary-600 hover:text-secondary-900 hover:bg-secondary-100'
                )}
              >
                <item.icon
                  className={clsx(
                    'mr-3 h-5 w-5 flex-shrink-0',
                    isActive ? 'text-primary-600' : 'text-secondary-400 group-hover:text-secondary-600'
                  )}
                />
                {item.name}
              </NavLink>
            )
          })}
        </div>
      </nav>

      {/* Footer */}
      <div className="px-6 py-4 border-t border-secondary-200">
        <div className="flex items-center space-x-3">
          <div className="h-8 w-8 bg-secondary-200 rounded-full flex items-center justify-center">
            <ChartBarIcon className="h-4 w-4 text-secondary-600" />
          </div>
          <div>
            <p className="text-xs font-medium text-secondary-900">
              Platform Status
            </p>
            <p className="text-xs text-success-600">
              All systems operational
            </p>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* Mobile sidebar */}
      <Transition.Root show={isOpen} as={Fragment}>
        <Dialog as="div" className="relative z-50 md:hidden" onClose={onClose}>
          <Transition.Child
            as={Fragment}
            enter="transition-opacity ease-linear duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="transition-opacity ease-linear duration-300"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-secondary-900/80" />
          </Transition.Child>

          <div className="fixed inset-0 flex">
            <Transition.Child
              as={Fragment}
              enter="transition ease-in-out duration-300 transform"
              enterFrom="-translate-x-full"
              enterTo="translate-x-0"
              leave="transition ease-in-out duration-300 transform"
              leaveFrom="translate-x-0"
              leaveTo="-translate-x-full"
            >
              <Dialog.Panel className="relative mr-16 flex w-full max-w-xs flex-1">
                <div className="flex grow flex-col gap-y-5 overflow-y-auto bg-white">
                  <SidebarContent />
                </div>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </Dialog>
      </Transition.Root>

      {/* Desktop sidebar */}
      <div className="hidden md:fixed md:inset-y-0 md:z-50 md:flex md:w-72 md:flex-col">
        <div className="flex grow flex-col gap-y-5 overflow-y-auto bg-white border-r border-secondary-200">
          <SidebarContent />
        </div>
      </div>

      {/* Desktop content offset */}
      <div className="hidden md:block md:w-72 md:flex-shrink-0" />
    </>
  )
}

export default Sidebar
