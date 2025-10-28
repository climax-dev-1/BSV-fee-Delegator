const cron = require('node-cron');
const logger = require('../utils/logger');
const utxoPoolService = require('../services/utxoPoolService');
const transactionService = require('../services/transactionService');
const walletService = require('../services/walletService');
const { utils: redisUtils } = require('../config/redis');

class UTXOSyncJob {
  constructor() {
    this.isRunning = false;
    this.syncInterval = process.env.UTXO_SYNC_INTERVAL || '*/5 * * * *'; // Every 5 minutes by default
  }

  // Start the UTXO sync job
  start() {
    logger.info('Starting UTXO sync job...');
    
    // Run sync job on schedule
    this.job = cron.schedule(this.syncInterval, async () => {
      if (this.isRunning) {
        logger.info('UTXO sync job already running, skipping...');
        return;
      }

      this.isRunning = true;
      
      try {
        await this.syncAllUTXOs();
      } catch (error) {
        logger.logError(error, { action: 'utxoSyncJob' });
      } finally {
        this.isRunning = false;
      }
    });

    // Run initial sync
    this.runInitialSync();
  }

  // Stop the job
  stop() {
    if (this.job) {
      this.job.stop();
      logger.info('UTXO sync job stopped');
    }
  }

  // Run initial sync on startup
  async runInitialSync() {
    logger.info('Running initial UTXO sync...');
    
    try {
      await this.syncAllUTXOs();
      logger.info('Initial UTXO sync completed');
    } catch (error) {
      logger.logError(error, { action: 'initialUTXOSync' });
    }
  }

  // Sync all UTXOs
  async syncAllUTXOs() {
    const startTime = Date.now();
    logger.info('Starting UTXO sync...');

    try {
      // Get all wallet keys
      const walletKeys = await redisUtils.keys('wallet:*');
      const wallets = [];
      
      // Filter out sub-keys and get actual wallets
      for (const key of walletKeys) {
        if (!key.includes(':addresses') && !key.includes(':utxos')) {
          const wallet = await redisUtils.get(key);
          if (wallet) {
            wallets.push(wallet);
          }
        }
      }

      logger.info(`Found ${wallets.length} wallets to sync`);

      const results = {
        synced: 0,
        failed: 0,
        totalUTXOs: 0,
        totalAmount: 0
      };

      // Group wallets by user for efficient processing
      const walletsByUser = {};
      for (const wallet of wallets) {
        if (!walletsByUser[wallet.userId]) {
          walletsByUser[wallet.userId] = [];
        }
        walletsByUser[wallet.userId].push(wallet);
      }

      // Sync each user's wallets
      for (const [userId, userWallets] of Object.entries(walletsByUser)) {
        for (const wallet of userWallets) {
          try {
            // Get wallet UTXOs
            const utxos = await walletService.getWalletUTXOs(wallet.id, userId);
            
            // Sync wallet UTXOs
            const syncResult = await utxoPoolService.syncWalletUTXOs(wallet.id, userId, utxos);
            results.synced++;
            
            // Monitor recent transactions
            try {
              await transactionService.monitorWalletTransactions(wallet.id, userId);
            } catch (txError) {
              logger.logError(txError, { 
                action: 'monitorWalletTransactions', 
                walletId: wallet.id 
              });
            }
          } catch (error) {
            results.failed++;
            logger.logError(error, { 
              action: 'syncWalletUTXOs', 
              walletId: wallet.id 
            });
          }
        }
      }

      // Get final pool stats
      const poolStats = await utxoPoolService.getPoolStats();
      results.totalUTXOs = poolStats.totalUTXOs;
      results.totalAmount = poolStats.totalAmount;

      const duration = Date.now() - startTime;
      
      logger.info('UTXO sync completed', {
        duration,
        synced: results.synced,
        failed: results.failed,
        totalUTXOs: results.totalUTXOs,
        totalAmount: results.totalAmount
      });

      // Store sync stats
      await redisUtils.setex('utxo:sync:last_run', 3600, {
        timestamp: new Date().toISOString(),
        duration,
        results
      });

      return results;
    } catch (error) {
      logger.logError(error, { action: 'syncAllUTXOs' });
      throw error;
    }
  }

  // Get last sync status
  async getLastSyncStatus() {
    try {
      const lastRun = await redisUtils.get('utxo:sync:last_run');
      const poolStats = await utxoPoolService.getPoolStats();
      
      return {
        lastRun: lastRun || null,
        poolStats,
        isRunning: this.isRunning,
        nextRun: null // node-cron doesn't provide nextDates method
      };
    } catch (error) {
      logger.logError(error, { action: 'getLastSyncStatus' });
      return {
        lastRun: null,
        poolStats: null,
        isRunning: this.isRunning,
        nextRun: null
      };
    }
  }
}

module.exports = new UTXOSyncJob();
