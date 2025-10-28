const logger = require('../utils/logger');
const whatsOnChainService = require('./whatsOnChainService');
const walletService = require('./walletService');
const utxoPoolService = require('./utxoPoolService');
const { utils: redisUtils } = require('../config/redis');
const { 
  ValidationError, 
  NotFoundError, 
  BSVError 
} = require('../middleware/errorHandler');

class TransactionService {
  constructor() {
    this.cacheTimeout = 1800; // 30 minutes cache for transactions (increased due to rate limits)
    this.lastApiCall = 0; // Track last API call time for global rate limiting
    this.minApiInterval = 2000; // Minimum 2 seconds between any API calls
  }

  // Global rate limiter to ensure minimum delay between API calls
  async waitForRateLimit() {
    const now = Date.now();
    const timeSinceLastCall = now - this.lastApiCall;
    
    if (timeSinceLastCall < this.minApiInterval) {
      const waitTime = this.minApiInterval - timeSinceLastCall;
      logger.info(`Global rate limit: waiting ${waitTime}ms before next API call`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
    
    this.lastApiCall = Date.now();
  }

  // Get transactions for a specific wallet
  async getWalletTransactions(walletId, userId, options = {}) {
    try {
      const { limit = 50, offset = 0, sortBy = 'time', sortOrder = 'desc' } = options;

      // Verify wallet ownership
      const wallet = await walletService.getWallet(walletId, userId);
      
      if (!wallet || !wallet.addresses || wallet.addresses.length === 0) {
        return {
          transactions: [],
          total: 0,
          walletId,
          limit: parseInt(limit),
          offset: parseInt(offset)
        };
      }

      // Create cache key
      const cacheKey = `wallet:transactions:${walletId}:${limit}:${offset}:${sortBy}:${sortOrder}`;
      const cached = await redisUtils.get(cacheKey);
      
      if (cached) {
        logger.info('Retrieved wallet transactions from cache', { walletId, userId });
        return cached;
      }

      // Get transactions for all addresses in the wallet
      const allTransactions = [];
      
      for (const addressObj of wallet.addresses) {
        try {
          // Apply global rate limiting before each API call
          await this.waitForRateLimit();

          const addressHistory = await whatsOnChainService.getAddressHistory(
            addressObj.address, 
            100, // Get more transactions per address
            0
          );

          // Transform and enrich transactions
          const enrichedTransactions = addressHistory.map(tx => this.enrichTransaction(tx, addressObj, wallet));
          allTransactions.push(...enrichedTransactions);
        } catch (error) {
          logger.logError(error, { 
            action: 'getAddressTransactions', 
            address: addressObj.address,
            walletId 
          });
          // Continue with other addresses even if one fails due to rate limiting
          if (error.message && error.message.includes('Rate limit exceeded')) {
            // Add exponential backoff delay if we hit rate limit
            const backoffDelay = Math.min(5000 + Math.random() * 2000, 10000); // 5-7 seconds with jitter, max 10s
            logger.info(`Rate limit hit, backing off for ${backoffDelay}ms`, { address: addressObj.address });
            await new Promise(resolve => setTimeout(resolve, backoffDelay));
          }
        }
      }

      // Remove duplicates (same transaction can appear in multiple addresses)
      const uniqueTransactions = this.removeDuplicateTransactions(allTransactions);

      // Sort transactions
      const sortedTransactions = this.sortTransactions(uniqueTransactions, sortBy, sortOrder);

      // Apply pagination
      const paginatedTransactions = sortedTransactions.slice(offset, offset + limit);

      const result = {
        transactions: paginatedTransactions,
        total: sortedTransactions.length,
        walletId,
        walletName: wallet.name,
        limit: parseInt(limit),
        offset: parseInt(offset)
      };

      // Cache the result
      await redisUtils.setex(cacheKey, this.cacheTimeout, result);

      logger.info('Retrieved wallet transactions', { 
        walletId, 
        userId, 
        count: paginatedTransactions.length,
        total: sortedTransactions.length 
      });

      return result;
    } catch (error) {
      logger.logError(error, { action: 'getWalletTransactions', walletId, userId });
      throw error;
    }
  }

  // Get transactions for all user wallets
  async getUserTransactions(userId, options = {}) {
    try {
      const { limit = 50, offset = 0, sortBy = 'time', sortOrder = 'desc' } = options;

      // Get all user wallets
      const wallets = await walletService.getUserWallets(userId);
      
      if (!wallets || wallets.length === 0) {
        return {
          transactions: [],
          total: 0,
          limit: parseInt(limit),
          offset: parseInt(offset)
        };
      }

      // Create cache key
      const cacheKey = `user:transactions:${userId}:${limit}:${offset}:${sortBy}:${sortOrder}`;
      const cached = await redisUtils.get(cacheKey);
      
      if (cached) {
        logger.info('Retrieved user transactions from cache', { userId });
        return cached;
      }

      // Get transactions from all wallets
      const allTransactions = [];
      
      for (const wallet of wallets) {
        try {
          // The getWalletTransactions method will handle its own rate limiting
          const walletTransactions = await this.getWalletTransactions(wallet.id, userId, {
            limit: 100, // Get more transactions per wallet
            offset: 0,
            sortBy,
            sortOrder
          });
          
          allTransactions.push(...walletTransactions.transactions);
        } catch (error) {
          logger.logError(error, { 
            action: 'getUserWalletTransactions', 
            walletId: wallet.id,
            userId 
          });
          // Continue with other wallets even if one fails due to rate limiting
          if (error.message && error.message.includes('Rate limit exceeded')) {
            // Add exponential backoff delay if we hit rate limit
            const backoffDelay = Math.min(10000 + Math.random() * 5000, 20000); // 10-15 seconds with jitter, max 20s
            logger.info(`Rate limit hit for wallet, backing off for ${backoffDelay}ms`, { walletId: wallet.id });
            await new Promise(resolve => setTimeout(resolve, backoffDelay));
          }
        }
      }

      // Remove duplicates and sort
      const uniqueTransactions = this.removeDuplicateTransactions(allTransactions);
      const sortedTransactions = this.sortTransactions(uniqueTransactions, sortBy, sortOrder);

      // Apply pagination
      const paginatedTransactions = sortedTransactions.slice(offset, offset + limit);

      const result = {
        transactions: paginatedTransactions,
        total: sortedTransactions.length,
        limit: parseInt(limit),
        offset: parseInt(offset)
      };

      // Cache the result
      await redisUtils.setex(cacheKey, this.cacheTimeout, result);

      logger.info('Retrieved user transactions', { 
        userId, 
        count: paginatedTransactions.length,
        total: sortedTransactions.length 
      });

      return result;
    } catch (error) {
      logger.logError(error, { action: 'getUserTransactions', userId });
      throw error;
    }
  }

  // Get a specific transaction by txid
  async getTransaction(txid, userId) {
    try {
      const cacheKey = `transaction:${txid}`;
      const cached = await redisUtils.get(cacheKey);
      
      if (cached) {
        return cached;
      }

      const transaction = await whatsOnChainService.getTransaction(txid);
      
      // Cache the transaction
      const cacheTime = transaction.confirmations > 0 ? 3600 : 300; // 1 hour for confirmed, 5 min for unconfirmed
      await redisUtils.setex(cacheKey, cacheTime, transaction);

      return transaction;
    } catch (error) {
      logger.logError(error, { action: 'getTransaction', txid, userId });
      throw error;
    }
  }

  // Enrich transaction with wallet-specific information
  enrichTransaction(tx, addressObj, wallet) {
    // Determine transaction type based on inputs/outputs
    const isIncoming = this.isIncomingTransaction(tx, addressObj.address);
    const amount = this.calculateTransactionAmount(tx, addressObj.address, isIncoming);

    return {
      id: tx.tx_hash,
      txid: tx.tx_hash,
      hash: tx.tx_hash,
      type: isIncoming ? 'incoming' : 'outgoing',
      direction: isIncoming ? 'in' : 'out',
      amount: Math.abs(amount),
      value: amount, // Keep original signed value
      confirmations: tx.confirmations || 0,
      timestamp: tx.time ? new Date(tx.time * 1000).toISOString() : new Date().toISOString(),
      time: tx.time,
      block_time: tx.time,
      block_height: tx.block_height,
      walletId: wallet.id,
      walletName: wallet.name,
      address: addressObj.address,
      addresses: [addressObj.address],
      fee: tx.fee || 0,
      fees: tx.fee || 0,
      status: tx.confirmations > 0 ? 'confirmed' : 'pending',
      size: tx.size,
      // Additional metadata
      addressPath: addressObj.path,
      addressIndex: addressObj.addressIndex
    };
  }

  // Determine if transaction is incoming for a specific address
  isIncomingTransaction(tx, address) {
    // Check if the address appears in outputs (incoming)
    if (tx.vout && tx.vout.some(output => 
      output.scriptPubKey && 
      output.scriptPubKey.addresses && 
      output.scriptPubKey.addresses.includes(address)
    )) {
      return true;
    }
    
    // If we can't determine from vout, check if it's in inputs (outgoing)
    if (tx.vin && tx.vin.some(input => 
      input.addr === address || 
      (input.scriptSig && input.scriptSig.addresses && input.scriptSig.addresses.includes(address))
    )) {
      return false;
    }

    // Default to incoming if we can't determine
    return true;
  }

  // Calculate transaction amount for a specific address
  calculateTransactionAmount(tx, address, isIncoming) {
    let amount = 0;

    if (isIncoming && tx.vout) {
      // Sum outputs to this address
      tx.vout.forEach(output => {
        if (output.scriptPubKey && 
            output.scriptPubKey.addresses && 
            output.scriptPubKey.addresses.includes(address)) {
          amount += Math.round(output.value * 100000000); // Convert to satoshis
        }
      });
    } else if (!isIncoming && tx.vin) {
      // Sum inputs from this address
      tx.vin.forEach(input => {
        if (input.addr === address || 
            (input.scriptSig && input.scriptSig.addresses && input.scriptSig.addresses.includes(address))) {
          amount += Math.round((input.value || 0) * 100000000); // Convert to satoshis
        }
      });
      amount = -amount; // Negative for outgoing
    }

    return amount;
  }

  // Remove duplicate transactions (same txid)
  removeDuplicateTransactions(transactions) {
    const seen = new Set();
    return transactions.filter(tx => {
      if (seen.has(tx.txid)) {
        return false;
      }
      seen.add(tx.txid);
      return true;
    });
  }

  // Sort transactions by specified field and order
  sortTransactions(transactions, sortBy = 'time', sortOrder = 'desc') {
    return transactions.sort((a, b) => {
      let aValue, bValue;

      switch (sortBy) {
        case 'amount':
        case 'value':
          aValue = Math.abs(a.amount || a.value || 0);
          bValue = Math.abs(b.amount || b.value || 0);
          break;
        case 'confirmations':
          aValue = a.confirmations || 0;
          bValue = b.confirmations || 0;
          break;
        case 'time':
        case 'timestamp':
        default:
          aValue = a.time || a.timestamp ? new Date(a.timestamp || a.time * 1000).getTime() : 0;
          bValue = b.time || b.timestamp ? new Date(b.timestamp || b.time * 1000).getTime() : 0;
      }

      if (sortOrder === 'asc') {
        return aValue - bValue;
      } else {
        return bValue - aValue;
      }
    });
  }

  // Search transactions by various criteria
  async searchTransactions(userId, searchTerm, options = {}) {
    try {
      const { limit = 50, offset = 0 } = options;

      // Get all user transactions first
      const allTransactions = await this.getUserTransactions(userId, {
        limit: 1000, // Get more for searching
        offset: 0
      });

      // Filter transactions based on search term
      const filteredTransactions = allTransactions.transactions.filter(tx => {
        const searchLower = searchTerm.toLowerCase();
        return (
          (tx.txid && tx.txid.toLowerCase().includes(searchLower)) ||
          (tx.address && tx.address.toLowerCase().includes(searchLower)) ||
          (tx.walletName && tx.walletName.toLowerCase().includes(searchLower)) ||
          (tx.type && tx.type.toLowerCase().includes(searchLower))
        );
      });

      // Apply pagination to filtered results
      const paginatedTransactions = filteredTransactions.slice(offset, offset + limit);

      return {
        transactions: paginatedTransactions,
        total: filteredTransactions.length,
        searchTerm,
        limit: parseInt(limit),
        offset: parseInt(offset)
      };
    } catch (error) {
      logger.logError(error, { action: 'searchTransactions', userId, searchTerm });
      throw error;
    }
  }

  // Get transaction statistics for a user
  async getTransactionStats(userId, options = {}) {
    try {
      const { timeframe = '30d' } = options;

      const cacheKey = `user:transaction:stats:${userId}:${timeframe}`;
      const cached = await redisUtils.get(cacheKey);
      
      if (cached) {
        return cached;
      }

      // Get all user transactions
      const allTransactions = await this.getUserTransactions(userId, {
        limit: 1000,
        offset: 0
      });

      const transactions = allTransactions.transactions;
      const now = new Date();
      let timeframeStart;

      // Calculate timeframe start
      switch (timeframe) {
        case '7d':
          timeframeStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          break;
        case '30d':
          timeframeStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
          break;
        case '90d':
          timeframeStart = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
          break;
        default:
          timeframeStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      }

      // Filter transactions within timeframe
      const recentTransactions = transactions.filter(tx => {
        const txDate = new Date(tx.timestamp || tx.time * 1000);
        return txDate >= timeframeStart;
      });

      // Calculate statistics
      const stats = {
        total: transactions.length,
        recent: recentTransactions.length,
        incoming: recentTransactions.filter(tx => tx.type === 'incoming').length,
        outgoing: recentTransactions.filter(tx => tx.type === 'outgoing').length,
        totalIncoming: recentTransactions
          .filter(tx => tx.type === 'incoming')
          .reduce((sum, tx) => sum + (tx.amount || 0), 0),
        totalOutgoing: recentTransactions
          .filter(tx => tx.type === 'outgoing')
          .reduce((sum, tx) => sum + (tx.amount || 0), 0),
        confirmed: recentTransactions.filter(tx => tx.confirmations > 0).length,
        pending: recentTransactions.filter(tx => tx.confirmations === 0).length,
        timeframe,
        timeframeStart: timeframeStart.toISOString(),
        timeframeEnd: now.toISOString()
      };

      // Cache the stats
      await redisUtils.setex(cacheKey, 600, stats); // 10 minutes cache

      return stats;
    } catch (error) {
      logger.logError(error, { action: 'getTransactionStats', userId });
      throw error;
    }
  }

  // Monitor and sync new transactions for a wallet
  async monitorWalletTransactions(walletId, userId) {
    try {
      const wallet = await walletService.getWallet(walletId, userId);
      if (!wallet) {
        throw new NotFoundError('Wallet not found');
      }

      const transactions = await this.getWalletTransactions(walletId, userId, { 
        limit: 10,
        sort: 'time:desc' 
      });

      // Sync wallet UTXOs to pool instead of monitoring individual transactions
      try {
        await utxoPoolService.syncWalletUTXOs(walletId, userId);
      } catch (error) {
        logger.logError(error, { 
          action: 'syncWalletUTXOs', 
          walletId 
        });
      }

      return {
        monitored: transactions.length,
        walletId
      };
    } catch (error) {
      logger.logError(error, { action: 'monitorWalletTransactions', walletId });
      throw error;
    }
  }

  // Monitor all user wallet transactions
  async monitorAllUserTransactions(userId) {
    try {
      const wallets = await walletService.getUserWallets(userId);
      const results = {
        monitored: 0,
        failed: 0,
        wallets: []
      };

      for (const wallet of wallets) {
        try {
          const result = await this.monitorWalletTransactions(wallet.id, userId);
          results.monitored += result.monitored;
          results.wallets.push({
            walletId: wallet.id,
            walletName: wallet.name,
            monitored: result.monitored
          });
        } catch (error) {
          results.failed++;
          logger.logError(error, { 
            action: 'monitorWalletTransactions', 
            walletId: wallet.id 
          });
        }
      }

      return results;
    } catch (error) {
      logger.logError(error, { action: 'monitorAllUserTransactions', userId });
      throw error;
    }
  }
}

module.exports = new TransactionService();
