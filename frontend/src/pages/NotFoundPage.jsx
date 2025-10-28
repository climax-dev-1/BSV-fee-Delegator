import React from 'react'
import { Link } from 'react-router-dom'
import { HomeIcon, ArrowLeftIcon } from '@heroicons/react/24/outline'

const NotFoundPage = () => {
  return (
    <div className="min-h-screen bg-secondary-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="text-center">
          {/* 404 Illustration */}
          <div className="mx-auto h-32 w-32 bg-gradient-to-r from-primary-600 to-primary-700 rounded-full flex items-center justify-center shadow-fusion-lg mb-8">
            <span className="text-white font-bold text-6xl">404</span>
          </div>

          <h1 className="text-3xl font-bold text-secondary-900 mb-4">
            Page not found
          </h1>
          
          <p className="text-lg text-secondary-600 mb-8">
            Sorry, we couldn't find the page you're looking for.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              to="/dashboard"
              className="btn-primary inline-flex items-center"
            >
              <HomeIcon className="h-5 w-5 mr-2" />
              Go to Dashboard
            </Link>
            
            <button
              onClick={() => window.history.back()}
              className="btn-outline inline-flex items-center"
            >
              <ArrowLeftIcon className="h-5 w-5 mr-2" />
              Go Back
            </button>
          </div>

          {/* Additional help */}
          <div className="mt-12 text-center">
            <p className="text-sm text-secondary-500">
              Need help? Contact our support team at{' '}
              <a 
                href="mailto:support@merkle-works.com" 
                className="text-primary-600 hover:text-primary-500 font-medium"
              >
                support@merkle-works.com
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default NotFoundPage
