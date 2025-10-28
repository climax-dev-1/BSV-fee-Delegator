import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from 'react-query'
import { 
  Cog6ToothIcon,
  BellIcon,
  ShieldCheckIcon,
  GlobeAltIcon,
  PaintBrushIcon,
  KeyIcon,
  TrashIcon,
  ExclamationTriangleIcon
} from '@heroicons/react/24/outline'
import { authAPI, adminAPI } from '../../services/api'
import { useAuthStore } from '../../stores/authStore'
import LoadingSpinner from '../../components/UI/LoadingSpinner'
import toast from 'react-hot-toast'

const SettingsPage = () => {
  const { user } = useAuthStore()
  const [activeTab, setActiveTab] = useState('general')

  const tabs = [
    { id: 'general', name: 'General', icon: Cog6ToothIcon },
    { id: 'notifications', name: 'Notifications', icon: BellIcon },
    { id: 'security', name: 'Security', icon: ShieldCheckIcon },
    { id: 'api', name: 'API Keys', icon: KeyIcon },
    { id: 'appearance', name: 'Appearance', icon: PaintBrushIcon },
  ]

  if (user?.role === 'admin') {
    tabs.push({ id: 'admin', name: 'Admin', icon: ShieldCheckIcon })
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-secondary-900">Settings</h1>
        <p className="text-secondary-600">
          Manage your account settings and preferences
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Sidebar */}
        <div className="lg:col-span-1">
          <nav className="space-y-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-fusion transition-colors ${
                  activeTab === tab.id
                    ? 'bg-primary-100 text-primary-700'
                    : 'text-secondary-600 hover:text-secondary-900 hover:bg-secondary-100'
                }`}
              >
                <tab.icon className="mr-3 h-5 w-5" />
                {tab.name}
              </button>
            ))}
          </nav>
        </div>

        {/* Content */}
        <div className="lg:col-span-3">
          {activeTab === 'general' && <GeneralSettings />}
          {activeTab === 'notifications' && <NotificationSettings />}
          {activeTab === 'security' && <SecuritySettings />}
          {activeTab === 'api' && <APISettings />}
          {activeTab === 'appearance' && <AppearanceSettings />}
          {activeTab === 'admin' && user?.role === 'admin' && <AdminSettings />}
        </div>
      </div>
    </div>
  )
}

const GeneralSettings = () => {
  const { user } = useAuthStore()
  const [settings, setSettings] = useState({
    language: 'en',
    timezone: 'UTC',
    currency: 'BSV',
    dateFormat: 'MM/DD/YYYY',
    autoRefresh: true,
    refreshInterval: 30
  })

  const handleChange = (key, value) => {
    setSettings(prev => ({ ...prev, [key]: value }))
  }

  const handleSave = () => {
    // Save settings logic
    toast.success('Settings saved successfully')
  }

  return (
    <div className="space-y-6">
      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-semibold text-secondary-900">
            General Preferences
          </h3>
          <p className="text-sm text-secondary-600">
            Configure your general application preferences
          </p>
        </div>
        <div className="card-body space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="form-label">Language</label>
              <select
                className="form-select"
                value={settings.language}
                onChange={(e) => handleChange('language', e.target.value)}
              >
                <option value="en">English</option>
                <option value="es">Spanish</option>
                <option value="fr">French</option>
                <option value="de">German</option>
                <option value="ja">Japanese</option>
              </select>
            </div>

            <div>
              <label className="form-label">Timezone</label>
              <select
                className="form-select"
                value={settings.timezone}
                onChange={(e) => handleChange('timezone', e.target.value)}
              >
                <option value="UTC">UTC</option>
                <option value="America/New_York">Eastern Time</option>
                <option value="America/Chicago">Central Time</option>
                <option value="America/Denver">Mountain Time</option>
                <option value="America/Los_Angeles">Pacific Time</option>
                <option value="Europe/London">London</option>
                <option value="Europe/Paris">Paris</option>
                <option value="Asia/Tokyo">Tokyo</option>
              </select>
            </div>

            <div>
              <label className="form-label">Primary Currency</label>
              <select
                className="form-select"
                value={settings.currency}
                onChange={(e) => handleChange('currency', e.target.value)}
              >
                <option value="BSV">BSV</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
                <option value="JPY">JPY</option>
              </select>
            </div>

            <div>
              <label className="form-label">Date Format</label>
              <select
                className="form-select"
                value={settings.dateFormat}
                onChange={(e) => handleChange('dateFormat', e.target.value)}
              >
                <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              </select>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-medium text-secondary-900">Auto Refresh</h4>
                <p className="text-sm text-secondary-500">
                  Automatically refresh data in the background
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  className="sr-only peer"
                  checked={settings.autoRefresh}
                  onChange={(e) => handleChange('autoRefresh', e.target.checked)}
                />
                <div className="w-11 h-6 bg-secondary-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-secondary-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600"></div>
              </label>
            </div>

            {settings.autoRefresh && (
              <div>
                <label className="form-label">Refresh Interval (seconds)</label>
                <select
                  className="form-select"
                  value={settings.refreshInterval}
                  onChange={(e) => handleChange('refreshInterval', parseInt(e.target.value))}
                >
                  <option value={10}>10 seconds</option>
                  <option value={30}>30 seconds</option>
                  <option value={60}>1 minute</option>
                  <option value={300}>5 minutes</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button onClick={handleSave} className="btn-primary">
              Save Changes
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

const NotificationSettings = () => {
  const [notifications, setNotifications] = useState({
    email: {
      transactions: true,
      feeDelegation: true,
      utxoFanout: true,
      security: true,
      marketing: false
    },
    push: {
      transactions: true,
      feeDelegation: false,
      utxoFanout: false,
      security: true
    },
    sms: {
      security: false,
      highValue: false
    }
  })

  const handleChange = (category, key, value) => {
    setNotifications(prev => ({
      ...prev,
      [category]: {
        ...prev[category],
        [key]: value
      }
    }))
  }

  const handleSave = () => {
    toast.success('Notification preferences saved')
  }

  return (
    <div className="space-y-6">
      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-semibold text-secondary-900">
            Email Notifications
          </h3>
        </div>
        <div className="card-body space-y-4">
          {Object.entries({
            transactions: 'Transaction updates',
            feeDelegation: 'Fee delegation status',
            utxoFanout: 'UTXO fanout completion',
            security: 'Security alerts',
            marketing: 'Marketing updates'
          }).map(([key, label]) => (
            <div key={key} className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-medium text-secondary-900">{label}</h4>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  className="sr-only peer"
                  checked={notifications.email[key]}
                  onChange={(e) => handleChange('email', key, e.target.checked)}
                />
                <div className="w-11 h-6 bg-secondary-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-secondary-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600"></div>
              </label>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-semibold text-secondary-900">
            Push Notifications
          </h3>
        </div>
        <div className="card-body space-y-4">
          {Object.entries({
            transactions: 'Transaction updates',
            feeDelegation: 'Fee delegation status',
            utxoFanout: 'UTXO fanout completion',
            security: 'Security alerts'
          }).map(([key, label]) => (
            <div key={key} className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-medium text-secondary-900">{label}</h4>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  className="sr-only peer"
                  checked={notifications.push[key]}
                  onChange={(e) => handleChange('push', key, e.target.checked)}
                />
                <div className="w-11 h-6 bg-secondary-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-secondary-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600"></div>
              </label>
            </div>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <button onClick={handleSave} className="btn-primary">
          Save Changes
        </button>
      </div>
    </div>
  )
}

const SecuritySettings = () => {
  const [settings, setSettings] = useState({
    twoFactor: false,
    sessionTimeout: 24,
    loginNotifications: true,
    ipWhitelist: false
  })

  const handleChange = (key, value) => {
    setSettings(prev => ({ ...prev, [key]: value }))
  }

  return (
    <div className="space-y-6">
      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-semibold text-secondary-900">
            Security Settings
          </h3>
        </div>
        <div className="card-body space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-medium text-secondary-900">Two-Factor Authentication</h4>
              <p className="text-sm text-secondary-500">
                Add an extra layer of security to your account
              </p>
            </div>
            <button className="btn-primary btn-sm">
              Enable 2FA
            </button>
          </div>

          <div>
            <label className="form-label">Session Timeout (hours)</label>
            <select
              className="form-select"
              value={settings.sessionTimeout}
              onChange={(e) => handleChange('sessionTimeout', parseInt(e.target.value))}
            >
              <option value={1}>1 hour</option>
              <option value={8}>8 hours</option>
              <option value={24}>24 hours</option>
              <option value={168}>1 week</option>
            </select>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-medium text-secondary-900">Login Notifications</h4>
              <p className="text-sm text-secondary-500">
                Get notified when someone logs into your account
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={settings.loginNotifications}
                onChange={(e) => handleChange('loginNotifications', e.target.checked)}
              />
              <div className="w-11 h-6 bg-secondary-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-secondary-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600"></div>
            </label>
          </div>
        </div>
      </div>
    </div>
  )
}

const APISettings = () => {
  const [apiKeys, setApiKeys] = useState([])

  return (
    <div className="space-y-6">
      <div className="card">
        <div className="card-header flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-secondary-900">
              API Keys
            </h3>
            <p className="text-sm text-secondary-600">
              Manage your API keys for programmatic access
            </p>
          </div>
          <button className="btn-primary">
            <KeyIcon className="h-4 w-4 mr-2" />
            Generate API Key
          </button>
        </div>
        <div className="card-body">
          {apiKeys.length === 0 ? (
            <div className="text-center py-8">
              <KeyIcon className="mx-auto h-12 w-12 text-secondary-400" />
              <h3 className="mt-2 text-sm font-medium text-secondary-900">
                No API keys
              </h3>
              <p className="mt-1 text-sm text-secondary-500">
                Generate your first API key to get started with programmatic access.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* API keys would be listed here */}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

const AppearanceSettings = () => {
  const [theme, setTheme] = useState('light')
  const [density, setDensity] = useState('comfortable')

  return (
    <div className="space-y-6">
      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-semibold text-secondary-900">
            Appearance
          </h3>
        </div>
        <div className="card-body space-y-6">
          <div>
            <label className="form-label">Theme</label>
            <div className="grid grid-cols-3 gap-3 mt-2">
              {['light', 'dark', 'auto'].map((option) => (
                <label key={option} className="cursor-pointer">
                  <input
                    type="radio"
                    name="theme"
                    value={option}
                    checked={theme === option}
                    onChange={(e) => setTheme(e.target.value)}
                    className="sr-only peer"
                  />
                  <div className="p-3 border border-secondary-200 rounded-fusion peer-checked:border-primary-500 peer-checked:bg-primary-50 text-center">
                    <span className="text-sm font-medium text-secondary-900 capitalize">
                      {option}
                    </span>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="form-label">Density</label>
            <div className="grid grid-cols-3 gap-3 mt-2">
              {['compact', 'comfortable', 'spacious'].map((option) => (
                <label key={option} className="cursor-pointer">
                  <input
                    type="radio"
                    name="density"
                    value={option}
                    checked={density === option}
                    onChange={(e) => setDensity(e.target.value)}
                    className="sr-only peer"
                  />
                  <div className="p-3 border border-secondary-200 rounded-fusion peer-checked:border-primary-500 peer-checked:bg-primary-50 text-center">
                    <span className="text-sm font-medium text-secondary-900 capitalize">
                      {option}
                    </span>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

const AdminSettings = () => {
  const queryClient = useQueryClient()

  // Get system stats
  const { data: stats, isLoading } = useQuery(
    'admin-stats',
    adminAPI.getStats,
    { 
      select: data => data.data.stats,
      refetchInterval: 30000
    }
  )

  const broadcastMutation = useMutation(
    adminAPI.broadcastMessage,
    {
      onSuccess: () => {
        toast.success('Message broadcasted successfully')
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to broadcast message')
      }
    }
  )

  const [broadcastData, setBroadcastData] = useState({
    message: '',
    level: 'info'
  })

  const handleBroadcast = () => {
    if (!broadcastData.message.trim()) {
      toast.error('Please enter a message')
      return
    }
    broadcastMutation.mutate(broadcastData)
    setBroadcastData({ message: '', level: 'info' })
  }

  return (
    <div className="space-y-6">
      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-semibold text-secondary-900">
            System Statistics
          </h3>
        </div>
        <div className="card-body">
          {isLoading ? (
            <LoadingSpinner />
          ) : stats ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="text-center">
                <p className="text-2xl font-bold text-primary-600">
                  {stats.websocket?.totalConnections || 0}
                </p>
                <p className="text-sm text-secondary-600">Active Connections</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-success-600">
                  {stats.websocket?.uniqueUsers || 0}
                </p>
                <p className="text-sm text-secondary-600">Online Users</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-warning-600">
                  {Math.round(stats.system?.uptime / 3600) || 0}h
                </p>
                <p className="text-sm text-secondary-600">Uptime</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-secondary-600">
                  {Math.round(stats.system?.memory?.heapUsed / 1024 / 1024) || 0}MB
                </p>
                <p className="text-sm text-secondary-600">Memory Usage</p>
              </div>
            </div>
          ) : (
            <p className="text-secondary-500">Unable to load statistics</p>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-semibold text-secondary-900">
            Broadcast Message
          </h3>
          <p className="text-sm text-secondary-600">
            Send a message to all connected users
          </p>
        </div>
        <div className="card-body space-y-4">
          <div>
            <label className="form-label">Message</label>
            <textarea
              className="form-textarea"
              rows={3}
              placeholder="Enter your message..."
              value={broadcastData.message}
              onChange={(e) => setBroadcastData(prev => ({ ...prev, message: e.target.value }))}
            />
          </div>
          <div>
            <label className="form-label">Level</label>
            <select
              className="form-select"
              value={broadcastData.level}
              onChange={(e) => setBroadcastData(prev => ({ ...prev, level: e.target.value }))}
            >
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="error">Error</option>
            </select>
          </div>
          <div className="flex justify-end">
            <button
              onClick={handleBroadcast}
              disabled={broadcastMutation.isLoading}
              className="btn-primary"
            >
              {broadcastMutation.isLoading ? 'Broadcasting...' : 'Broadcast Message'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default SettingsPage
