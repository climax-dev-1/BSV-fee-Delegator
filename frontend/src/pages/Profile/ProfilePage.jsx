import React, { useState } from 'react'
import { useMutation } from 'react-query'
import { 
  UserCircleIcon,
  PencilIcon,
  KeyIcon,
  ClockIcon,
  ShieldCheckIcon,
  ExclamationTriangleIcon
} from '@heroicons/react/24/outline'
import { useAuthStore } from '../../stores/authStore'
import LoadingSpinner from '../../components/UI/LoadingSpinner'
import toast from 'react-hot-toast'

const ProfilePage = () => {
  const { user, updateProfile, changePassword } = useAuthStore()
  const [activeTab, setActiveTab] = useState('profile')
  const [isEditing, setIsEditing] = useState(false)

  const tabs = [
    { id: 'profile', name: 'Profile Information', icon: UserCircleIcon },
    { id: 'security', name: 'Security', icon: ShieldCheckIcon },
    { id: 'activity', name: 'Recent Activity', icon: ClockIcon },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center space-x-4">
        <div className="h-16 w-16 bg-primary-100 rounded-full flex items-center justify-center">
          <UserCircleIcon className="h-10 w-10 text-primary-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-secondary-900">
            {user?.firstName} {user?.lastName}
          </h1>
          <p className="text-secondary-600">{user?.email}</p>
          <div className="flex items-center space-x-2 mt-1">
            <span className={`badge ${user?.role === 'admin' ? 'badge-primary' : 'badge-secondary'}`}>
              {user?.role}
            </span>
            {user?.emailVerified ? (
              <span className="badge badge-success">Verified</span>
            ) : (
              <span className="badge badge-warning">Unverified</span>
            )}
          </div>
        </div>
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
          {activeTab === 'profile' && (
            <ProfileInformation 
              user={user} 
              isEditing={isEditing}
              setIsEditing={setIsEditing}
              updateProfile={updateProfile}
            />
          )}
          {activeTab === 'security' && (
            <SecuritySection changePassword={changePassword} />
          )}
          {activeTab === 'activity' && <ActivitySection />}
        </div>
      </div>
    </div>
  )
}

const ProfileInformation = ({ user, isEditing, setIsEditing, updateProfile }) => {
  const [formData, setFormData] = useState({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    email: user?.email || ''
  })
  const [errors, setErrors] = useState({})

  const updateMutation = useMutation(
    updateProfile,
    {
      onSuccess: () => {
        toast.success('Profile updated successfully')
        setIsEditing(false)
      },
      onError: (error) => {
        setErrors({ general: error.error || 'Failed to update profile' })
      }
    }
  )

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }))
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    const newErrors = {}

    if (!formData.firstName.trim()) {
      newErrors.firstName = 'First name is required'
    }
    if (!formData.lastName.trim()) {
      newErrors.lastName = 'Last name is required'
    }
    if (!formData.email.trim()) {
      newErrors.email = 'Email is required'
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = 'Email is invalid'
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors)
      return
    }

    updateMutation.mutate(formData)
  }

  const handleCancel = () => {
    setFormData({
      firstName: user?.firstName || '',
      lastName: user?.lastName || '',
      email: user?.email || ''
    })
    setErrors({})
    setIsEditing(false)
  }

  return (
    <div className="card">
      <div className="card-header flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-secondary-900">
            Profile Information
          </h3>
          <p className="text-sm text-secondary-600">
            Update your personal information and email address
          </p>
        </div>
        {!isEditing && (
          <button
            onClick={() => setIsEditing(true)}
            className="btn-outline btn-sm"
          >
            <PencilIcon className="h-4 w-4 mr-2" />
            Edit
          </button>
        )}
      </div>
      <div className="card-body">
        {errors.general && (
          <div className="alert-error mb-6">
            {errors.general}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label htmlFor="firstName" className="form-label">
                First Name
              </label>
              <input
                id="firstName"
                name="firstName"
                type="text"
                disabled={!isEditing}
                className={`form-input ${!isEditing ? 'bg-secondary-50' : ''} ${
                  errors.firstName ? 'border-error-300 focus:border-error-500 focus:ring-error-500' : ''
                }`}
                value={formData.firstName}
                onChange={handleChange}
              />
              {errors.firstName && (
                <p className="form-error">{errors.firstName}</p>
              )}
            </div>

            <div>
              <label htmlFor="lastName" className="form-label">
                Last Name
              </label>
              <input
                id="lastName"
                name="lastName"
                type="text"
                disabled={!isEditing}
                className={`form-input ${!isEditing ? 'bg-secondary-50' : ''} ${
                  errors.lastName ? 'border-error-300 focus:border-error-500 focus:ring-error-500' : ''
                }`}
                value={formData.lastName}
                onChange={handleChange}
              />
              {errors.lastName && (
                <p className="form-error">{errors.lastName}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="email" className="form-label">
              Email Address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              disabled={!isEditing}
              className={`form-input ${!isEditing ? 'bg-secondary-50' : ''} ${
                errors.email ? 'border-error-300 focus:border-error-500 focus:ring-error-500' : ''
              }`}
              value={formData.email}
              onChange={handleChange}
            />
            {errors.email && (
              <p className="form-error">{errors.email}</p>
            )}
            {!user?.emailVerified && (
              <div className="mt-2 flex items-center space-x-2">
                <ExclamationTriangleIcon className="h-4 w-4 text-warning-500" />
                <span className="text-sm text-warning-600">
                  Email not verified. 
                  <button className="ml-1 text-primary-600 hover:text-primary-700 underline">
                    Resend verification
                  </button>
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="form-label">Account Created</label>
              <p className="text-sm text-secondary-900">
                {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'N/A'}
              </p>
            </div>
            <div>
              <label className="form-label">Last Updated</label>
              <p className="text-sm text-secondary-900">
                {user?.updatedAt ? new Date(user.updatedAt).toLocaleDateString() : 'N/A'}
              </p>
            </div>
          </div>

          {isEditing && (
            <div className="flex items-center justify-end space-x-3 pt-4 border-t border-secondary-200">
              <button
                type="button"
                onClick={handleCancel}
                className="btn-outline"
                disabled={updateMutation.isLoading}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-primary"
                disabled={updateMutation.isLoading}
              >
                {updateMutation.isLoading ? (
                  <>
                    <LoadingSpinner size="sm" color="white" className="mr-2" />
                    Saving...
                  </>
                ) : (
                  'Save Changes'
                )}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  )
}

const SecuritySection = ({ changePassword }) => {
  const [formData, setFormData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  })
  const [errors, setErrors] = useState({})
  const [showPasswords, setShowPasswords] = useState({
    current: false,
    new: false,
    confirm: false
  })

  const changePasswordMutation = useMutation(
    changePassword,
    {
      onSuccess: () => {
        toast.success('Password changed successfully')
        setFormData({
          currentPassword: '',
          newPassword: '',
          confirmPassword: ''
        })
      },
      onError: (error) => {
        setErrors({ general: error.error || 'Failed to change password' })
      }
    }
  )

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }))
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    const newErrors = {}

    if (!formData.currentPassword) {
      newErrors.currentPassword = 'Current password is required'
    }
    if (!formData.newPassword) {
      newErrors.newPassword = 'New password is required'
    } else if (formData.newPassword.length < 8) {
      newErrors.newPassword = 'Password must be at least 8 characters'
    }
    if (!formData.confirmPassword) {
      newErrors.confirmPassword = 'Please confirm your new password'
    } else if (formData.newPassword !== formData.confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match'
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors)
      return
    }

    changePasswordMutation.mutate({
      currentPassword: formData.currentPassword,
      newPassword: formData.newPassword
    })
  }

  return (
    <div className="space-y-6">
      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-semibold text-secondary-900">
            Change Password
          </h3>
          <p className="text-sm text-secondary-600">
            Update your password to keep your account secure
          </p>
        </div>
        <div className="card-body">
          {errors.general && (
            <div className="alert-error mb-6">
              {errors.general}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label htmlFor="currentPassword" className="form-label">
                Current Password
              </label>
              <input
                id="currentPassword"
                name="currentPassword"
                type={showPasswords.current ? 'text' : 'password'}
                className={`form-input ${
                  errors.currentPassword ? 'border-error-300 focus:border-error-500 focus:ring-error-500' : ''
                }`}
                value={formData.currentPassword}
                onChange={handleChange}
              />
              {errors.currentPassword && (
                <p className="form-error">{errors.currentPassword}</p>
              )}
            </div>

            <div>
              <label htmlFor="newPassword" className="form-label">
                New Password
              </label>
              <input
                id="newPassword"
                name="newPassword"
                type={showPasswords.new ? 'text' : 'password'}
                className={`form-input ${
                  errors.newPassword ? 'border-error-300 focus:border-error-500 focus:ring-error-500' : ''
                }`}
                value={formData.newPassword}
                onChange={handleChange}
              />
              {errors.newPassword && (
                <p className="form-error">{errors.newPassword}</p>
              )}
            </div>

            <div>
              <label htmlFor="confirmPassword" className="form-label">
                Confirm New Password
              </label>
              <input
                id="confirmPassword"
                name="confirmPassword"
                type={showPasswords.confirm ? 'text' : 'password'}
                className={`form-input ${
                  errors.confirmPassword ? 'border-error-300 focus:border-error-500 focus:ring-error-500' : ''
                }`}
                value={formData.confirmPassword}
                onChange={handleChange}
              />
              {errors.confirmPassword && (
                <p className="form-error">{errors.confirmPassword}</p>
              )}
            </div>

            <div className="flex items-center justify-end">
              <button
                type="submit"
                className="btn-primary"
                disabled={changePasswordMutation.isLoading}
              >
                {changePasswordMutation.isLoading ? (
                  <>
                    <LoadingSpinner size="sm" color="white" className="mr-2" />
                    Changing...
                  </>
                ) : (
                  <>
                    <KeyIcon className="h-4 w-4 mr-2" />
                    Change Password
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-semibold text-secondary-900">
            Two-Factor Authentication
          </h3>
          <p className="text-sm text-secondary-600">
            Add an extra layer of security to your account
          </p>
        </div>
        <div className="card-body">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-medium text-secondary-900">
                Authenticator App
              </h4>
              <p className="text-sm text-secondary-500">
                Use an authenticator app to generate verification codes
              </p>
            </div>
            <button className="btn-primary btn-sm">
              Enable 2FA
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

const ActivitySection = () => {
  const activities = [
    {
      id: 1,
      type: 'login',
      description: 'Signed in from Chrome on Windows',
      timestamp: new Date(Date.now() - 3600000),
      ip: '192.168.1.100'
    },
    {
      id: 2,
      type: 'wallet_created',
      description: 'Created new wallet "Main Wallet"',
      timestamp: new Date(Date.now() - 7200000),
      ip: '192.168.1.100'
    },
    {
      id: 3,
      type: 'profile_updated',
      description: 'Updated profile information',
      timestamp: new Date(Date.now() - 86400000),
      ip: '192.168.1.100'
    }
  ]

  const getActivityIcon = (type) => {
    switch (type) {
      case 'login':
        return <ShieldCheckIcon className="h-4 w-4 text-success-500" />
      case 'wallet_created':
        return <UserCircleIcon className="h-4 w-4 text-primary-500" />
      case 'profile_updated':
        return <PencilIcon className="h-4 w-4 text-warning-500" />
      default:
        return <ClockIcon className="h-4 w-4 text-secondary-500" />
    }
  }

  return (
    <div className="card">
      <div className="card-header">
        <h3 className="text-lg font-semibold text-secondary-900">
          Recent Activity
        </h3>
        <p className="text-sm text-secondary-600">
          Your recent account activity and security events
        </p>
      </div>
      <div className="card-body">
        <div className="space-y-4">
          {activities.map((activity) => (
            <div key={activity.id} className="flex items-start space-x-3 p-3 bg-secondary-50 rounded-fusion">
              <div className="flex-shrink-0 mt-1">
                {getActivityIcon(activity.type)}
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-secondary-900">
                  {activity.description}
                </p>
                <div className="flex items-center space-x-4 mt-1 text-xs text-secondary-500">
                  <span>{activity.timestamp.toLocaleString()}</span>
                  <span>IP: {activity.ip}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default ProfilePage
