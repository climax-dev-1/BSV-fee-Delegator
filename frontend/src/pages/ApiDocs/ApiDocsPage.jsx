import React from 'react'

const ApiDocsPage = () => {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-secondary-900 mb-4">API Documentation</h1>
        <p className="text-lg text-secondary-600">
          Welcome to the BSV Platform API documentation. This page is currently being set up.
        </p>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="text-xl font-semibold text-secondary-900">Getting Started</h2>
        </div>
        <div className="card-body">
          <p className="text-secondary-600 mb-4">
            The BSV Platform API provides comprehensive endpoints for:
          </p>
          <ul className="list-disc list-inside space-y-2 text-secondary-600">
            <li>Wallet management and HD wallet operations</li>
            <li>Fee delegation for third-party transaction fee payment</li>
            <li>UTXO fanout operations for splitting UTXOs</li>
            <li>Blockchain data access and transaction history</li>
            <li>Real-time WebSocket notifications</li>
          </ul>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="text-xl font-semibold text-secondary-900">Base URL</h2>
        </div>
        <div className="card-body">
          <div className="bg-secondary-100 rounded-lg p-4">
            <code className="text-secondary-800">
              {window.location.origin}/api
            </code>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="text-xl font-semibold text-secondary-900">Authentication</h2>
        </div>
        <div className="card-body">
          <p className="text-secondary-600">
            Most endpoints require JWT authentication. Include your access token in the Authorization header:
          </p>
          <div className="bg-secondary-100 rounded-lg p-4 mt-4">
            <code className="text-secondary-800">
              Authorization: Bearer YOUR_JWT_TOKEN
            </code>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="text-xl font-semibold text-secondary-900">Common Endpoints</h2>
        </div>
        <div className="card-body">
          <div className="space-y-4">
            <div>
              <h3 className="font-medium text-secondary-900">Authentication</h3>
              <ul className="text-sm text-secondary-600 mt-2 space-y-1">
                <li><code>POST /api/auth/register</code> - Register new user</li>
                <li><code>POST /api/auth/login</code> - User login</li>
                <li><code>POST /api/auth/logout</code> - User logout</li>
              </ul>
            </div>
            
            <div>
              <h3 className="font-medium text-secondary-900">Wallets</h3>
              <ul className="text-sm text-secondary-600 mt-2 space-y-1">
                <li><code>GET /api/wallets</code> - Get user wallets</li>
                <li><code>POST /api/wallets</code> - Create new wallet</li>
                <li><code>POST /api/wallets/import</code> - Import wallet from mnemonic</li>
                <li><code>POST /api/wallets/import-xprv</code> - Import wallet from xprv</li>
              </ul>
            </div>
            
            <div>
              <h3 className="font-medium text-secondary-900">Fee Delegation</h3>
              <ul className="text-sm text-secondary-600 mt-2 space-y-1">
                <li><code>POST /api/fee-delegation/requests</code> - Create fee delegation request</li>
                <li><code>GET /api/fee-delegation/requests</code> - Get user requests</li>
                <li><code>POST /api/fee-delegation/requests/:id/process</code> - Process request</li>
              </ul>
            </div>
            
            <div>
              <h3 className="font-medium text-secondary-900">UTXO Fanout</h3>
              <ul className="text-sm text-secondary-600 mt-2 space-y-1">
                <li><code>POST /api/utxo-fanout/requests</code> - Create fanout request</li>
                <li><code>POST /api/utxo-fanout/preview</code> - Preview fanout plan</li>
                <li><code>POST /api/utxo-fanout/requests/:id/execute</code> - Execute fanout</li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="text-xl font-semibold text-secondary-900">Response Format</h2>
        </div>
        <div className="card-body">
          <p className="text-secondary-600 mb-4">All API responses follow this format:</p>
          <div className="bg-secondary-100 rounded-lg p-4">
            <pre className="text-sm text-secondary-800">{`{
  "success": true,
  "message": "Operation completed successfully",
  "data": {
    // Response data here
  }
}`}</pre>
          </div>
        </div>
      </div>
    </div>
  )
}

export default ApiDocsPage
