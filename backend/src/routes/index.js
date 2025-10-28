const express = require('express');
const authRoutes = require('./authRoutes');
const walletRoutes = require('./walletRoutes');
const transactionRoutes = require('./transactionRoutes');
const feeDelegationRoutes = require('./feeDelegationRoutes');
const utxoFanoutRoutes = require('./utxoFanoutRoutes');
const blockchainRoutes = require('./blockchainRoutes');
const adminRoutes = require('./adminRoutes');

const router = express.Router();

// API version
router.get('/', (req, res) => {
  res.json({
    name: 'BSV Fee Delegator & UTXO Fanout Platform API',
    version: '1.0.0',
    description: 'Production-grade BSV blockchain platform for fee delegation and UTXO fanout operations',
    endpoints: {
      auth: '/api/auth',
      wallets: '/api/wallets',
      transactions: '/api/transactions',
      feeDelegation: '/api/fee-delegation',
      utxoFanout: '/api/utxo-fanout',
      blockchain: '/api/blockchain',
      admin: '/api/admin'
    },
    documentation: '/api-docs',
    status: 'operational',
    timestamp: new Date().toISOString()
  });
});

// Mount routes
router.use('/auth', authRoutes);
router.use('/wallets', walletRoutes);
router.use('/transactions', transactionRoutes);
router.use('/fee-delegation', feeDelegationRoutes);
router.use('/utxo-fanout', utxoFanoutRoutes);
router.use('/blockchain', blockchainRoutes);
router.use('/admin', adminRoutes);

module.exports = router;
