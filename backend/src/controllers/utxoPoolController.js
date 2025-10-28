const utxoPoolService = require('../services/utxoPoolService');
const utxoSyncJob = require('../jobs/utxoSyncJob');
const { asyncHandler } = require('../middleware/errorHandler');
const { utils: redisUtils } = require('../config/redis');
const logger = require('../utils/logger');

class UTXOPoolController {
  // Get pool statistics
  getPoolStats = asyncHandler(async (req, res) => {
    const stats = await utxoPoolService.getPoolStats();

    res.json({
      success: true,
      data: { stats }
    });
  });

  // Sync wallet UTXOs to pool
  syncWalletUTXOs = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { walletId } = req.params;

    const result = await utxoPoolService.syncWalletUTXOs(walletId, userId);

    res.json({
      success: true,
      message: 'Wallet UTXOs synced successfully',
      data: result
    });
  });

  // Sync all user wallets
  syncAllUserWallets = asyncHandler(async (req, res) => {
    // Run the global sync job which processes all wallets grouped by user
    const result = await utxoSyncJob.syncAllUTXOs();

    res.json({
      success: true,
      message: 'UTXO pool sync completed',
      data: result
    });
  });

  // Get available UTXOs from pool
  getAvailableUTXOs = asyncHandler(async (req, res) => {
    const { minAmount = 546, maxAmount, limit = 50 } = req.query;

    // Get UTXOs from pool within amount range
    const utxoKeys = await redisUtils.zrangebyscore(
      'utxo:pool:by_amount',
      minAmount,
      maxAmount || '+inf',
      'LIMIT',
      0,
      limit
    );

    const utxos = [];
    for (const key of utxoKeys) {
      const utxoData = await redisUtils.hget('utxo:pool', key);
      if (utxoData) {
        const utxo = JSON.parse(utxoData);
        if (utxo.status === 'available') {
          utxos.push(utxo);
        }
      }
    }

    res.json({
      success: true,
      data: { utxos }
    });
  });

  // Reserve UTXOs for fee delegation
  reserveUTXOs = asyncHandler(async (req, res) => {
    const { amount, maxUTXOs = 5 } = req.body;

    if (!amount || amount <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Valid amount is required'
      });
    }

    const utxos = await utxoPoolService.getUTXOsFromPool(amount, maxUTXOs);

    res.json({
      success: true,
      message: 'UTXOs reserved successfully',
      data: { 
        utxos,
        totalAmount: utxos.reduce((sum, utxo) => sum + utxo.value, 0)
      }
    });
  });

  // Release reserved UTXOs
  releaseUTXOs = asyncHandler(async (req, res) => {
    const { utxoKeys } = req.body;

    if (!Array.isArray(utxoKeys) || utxoKeys.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'UTXO keys array is required'
      });
    }

    const results = {
      released: [],
      failed: []
    };

    for (const utxoKey of utxoKeys) {
      try {
        await utxoPoolService.releaseUTXO(utxoKey);
        results.released.push(utxoKey);
      } catch (error) {
        results.failed.push({ utxoKey, error: error.message });
      }
    }

    res.json({
      success: true,
      message: 'UTXOs release completed',
      data: results
    });
  });

  // Remove spent UTXOs
  removeSpentUTXOs = asyncHandler(async (req, res) => {
    const { utxoKeys } = req.body;

    if (!Array.isArray(utxoKeys) || utxoKeys.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'UTXO keys array is required'
      });
    }

    const results = {
      removed: [],
      failed: []
    };

    for (const utxoKey of utxoKeys) {
      try {
        await utxoPoolService.removeUTXOFromPool(utxoKey);
        results.removed.push(utxoKey);
      } catch (error) {
        results.failed.push({ utxoKey, error: error.message });
      }
    }

    res.json({
      success: true,
      message: 'Spent UTXOs removed',
      data: results
    });
  });

  // Get sync status
  getSyncStatus = asyncHandler(async (req, res) => {
    const status = await utxoSyncJob.getLastSyncStatus();

    res.json({
      success: true,
      data: status
    });
  });

  // Trigger manual sync
  triggerManualSync = asyncHandler(async (req, res) => {
    if (utxoSyncJob.isRunning) {
      return res.status(409).json({
        success: false,
        error: 'Sync job is already running'
      });
    }

    // Start sync in background
    utxoSyncJob.syncAllUTXOs()
      .then(result => {
        logger.info('Manual UTXO sync completed', result);
      })
      .catch(error => {
        logger.logError(error, { action: 'manualUTXOSync' });
      });

    res.json({
      success: true,
      message: 'UTXO sync started',
      data: {
        startedAt: new Date().toISOString()
      }
    });
  });

  // Recalculate pool statistics
  recalculateStats = asyncHandler(async (req, res) => {
    // Get all UTXOs from pool
    const poolKey = 'utxo:pool';
    const statsKey = 'utxo:pool:stats';
    
    const utxoKeys = await redisUtils.hkeys(poolKey);
    let totalAmount = 0;
    let availableCount = 0;
    let reservedCount = 0;

    for (const key of utxoKeys) {
      const utxoData = await redisUtils.hget(poolKey, key);
      if (utxoData) {
        const utxo = JSON.parse(utxoData);
        totalAmount += utxo.value || 0;
        
        if (utxo.status === 'available') {
          availableCount++;
        } else if (utxo.status === 'reserved') {
          reservedCount++;
        }
      }
    }

    // Update stats
    const stats = {
      totalAmount: totalAmount.toString(),
      availableUTXOs: availableCount.toString(),
      reservedUTXOs: reservedCount.toString(),
      lastUpdated: new Date().toISOString()
    };

    await redisUtils.hmset(statsKey, stats);

    res.json({
      success: true,
      message: 'Pool statistics recalculated',
      data: {
        totalUTXOs: utxoKeys.length,
        totalAmount,
        availableUTXOs: availableCount,
        reservedUTXOs: reservedCount
      }
    });
  });
}

module.exports = new UTXOPoolController();
