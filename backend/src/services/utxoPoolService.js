const { utils: redisUtils } = require('../config/redis');
const logger = require('../utils/logger');
const { 
  ValidationError, 
  BSVError, 
  NotFoundError 
} = require('../middleware/errorHandler');

class UTXOPoolService {
  constructor() {
    this.poolKey = 'utxo:pool';
    this.poolByAmountKey = 'utxo:pool:by_amount';
    this.poolByWalletKey = 'utxo:pool:by_wallet';
    this.poolStatsKey = 'utxo:pool:stats';
    this.minPoolAmount = 16; // dust limit
  }

  // Add UTXO to pool
  async addUTXOToPool(utxo, walletId, userId) {
    try {
      const utxoKey = `${utxo.tx_hash}:${utxo.tx_pos}`;
      const utxoData = {
        ...utxo,
        walletId,
        userId,
        addedAt: new Date().toISOString(),
        status: 'available'
      };

      // Store UTXO data
      await redisUtils.hset(this.poolKey, utxoKey, JSON.stringify(utxoData));
      
      // Add to sorted set by amount for efficient retrieval
      await redisUtils.zadd(this.poolByAmountKey, utxo.value, utxoKey);
      
      // Add to wallet index
      await redisUtils.sadd(`${this.poolByWalletKey}:${walletId}`, utxoKey);
      
      // Update stats
      await this.updatePoolStats('add', utxo.value);

      logger.logTransaction(utxoKey, 'utxo_added_to_pool', {
        walletId,
        userId,
        amount: utxo.value,
        address: utxo.address
      });

      return utxoData;
    } catch (error) {
      logger.logError(error, { action: 'addUTXOToPool', utxo });
      throw error;
    }
  }

  // Add multiple UTXOs to pool
  async addUTXOsToPool(utxos, walletId, userId) {
    const results = {
      added: [],
      failed: [],
      totalAmount: 0
    };

    for (const utxo of utxos) {
      try {
        // Skip dust UTXOs
        if (utxo.value < this.minPoolAmount) {
          results.failed.push({
            utxo,
            reason: 'Below dust limit'
          });
          continue;
        }

        const added = await this.addUTXOToPool(utxo, walletId, userId);
        results.added.push(added);
        results.totalAmount += utxo.value;
      } catch (error) {
        results.failed.push({
          utxo,
          error: error.message
        });
      }
    }

    return results;
  }

  // Get UTXO from pool by amount
  async getUTXOFromPool(requiredAmount, excludeWalletId = null) {
    try {
      // Get UTXOs sorted by amount (ascending)
      const utxoKeys = await redisUtils.zrangebyscore(
        this.poolByAmountKey,
        requiredAmount,
        '+inf',
        'LIMIT',
        0,
        10
      );

      for (const utxoKey of utxoKeys) {
        const utxoData = await redisUtils.hget(this.poolKey, utxoKey);
        if (!utxoData) continue;

        const utxo = JSON.parse(utxoData);
        
        // Skip if from excluded wallet
        if (excludeWalletId && utxo.walletId === excludeWalletId) {
          continue;
        }

        // Skip if not available
        if (utxo.status !== 'available') {
          continue;
        }

        // Mark as reserved
        utxo.status = 'reserved';
        utxo.reservedAt = new Date().toISOString();
        await redisUtils.hset(this.poolKey, utxoKey, JSON.stringify(utxo));

        return utxo;
      }

      throw new BSVError('No suitable UTXO found in pool', 'INSUFFICIENT_POOL_FUNDS');
    } catch (error) {
      logger.logError(error, { action: 'getUTXOFromPool', requiredAmount });
      throw error;
    }
  }

  // Get multiple UTXOs from pool
  async getUTXOsFromPool(totalAmount, excludeWalletId = null) {
    try {
      const selectedUTXOs = [];
      let currentAmount = 0;

      // Get all available UTXOs sorted by amount
      const utxoKeys = await redisUtils.zrevrange(this.poolByAmountKey, 0, -1);

      for (const utxoKey of utxoKeys) {
        if (currentAmount >= totalAmount) break;

        const utxoData = await redisUtils.hget(this.poolKey, utxoKey);
        if (!utxoData) continue;

        const utxo = JSON.parse(utxoData);
        
        // Skip if from excluded wallet
        if (excludeWalletId && utxo.walletId === excludeWalletId) {
          continue;
        }

        // Skip if not available
        if (utxo.status !== 'available') {
          continue;
        }

        // Mark as reserved
        utxo.status = 'reserved';
        utxo.reservedAt = new Date().toISOString();
        await redisUtils.hset(this.poolKey, utxoKey, JSON.stringify(utxo));

        selectedUTXOs.push(utxo);
        currentAmount += utxo.value;
      }

      if (currentAmount < totalAmount) {
        // Release reserved UTXOs if we can't meet the requirement
        for (const utxo of selectedUTXOs) {
          await this.releaseUTXO(`${utxo.tx_hash}:${utxo.tx_pos}`);
        }
        throw new BSVError('Insufficient UTXOs in pool', 'INSUFFICIENT_POOL_FUNDS');
      }

      return selectedUTXOs;
    } catch (error) {
      logger.logError(error, { action: 'getUTXOsFromPool', totalAmount });
      throw error;
    }
  }

  // Release UTXO back to available
  async releaseUTXO(utxoKey) {
    try {
      const utxoData = await redisUtils.hget(this.poolKey, utxoKey);
      if (!utxoData) return;

      const utxo = JSON.parse(utxoData);
      utxo.status = 'available';
      delete utxo.reservedAt;
      
      await redisUtils.hset(this.poolKey, utxoKey, JSON.stringify(utxo));

      logger.logTransaction(utxoKey, 'utxo_released_in_pool', {
        walletId: utxo.walletId,
        amount: utxo.value
      });
    } catch (error) {
      logger.logError(error, { action: 'releaseUTXO', utxoKey });
    }
  }

  // Remove UTXO from pool (after spending)
  async removeUTXOFromPool(utxoKey) {
    try {
      const utxoData = await redisUtils.hget(this.poolKey, utxoKey);
      if (!utxoData) return;

      const utxo = JSON.parse(utxoData);

      // Remove from all indexes
      await redisUtils.hdel(this.poolKey, utxoKey);
      await redisUtils.zrem(this.poolByAmountKey, utxoKey);
      await redisUtils.srem(`${this.poolByWalletKey}:${utxo.walletId}`, utxoKey);

      // Update stats
      await this.updatePoolStats('remove', utxo.value);

      logger.logTransaction(utxoKey, 'utxo_removed_from_pool', {
        walletId: utxo.walletId,
        amount: utxo.value,
        reason: 'spent'
      });
    } catch (error) {
      logger.logError(error, { action: 'removeUTXOFromPool', utxoKey });
    }
  }

  // Get pool statistics
  async getPoolStats() {
    try {
      const stats = await redisUtils.hgetall(this.poolStatsKey);
      const utxoCount = await redisUtils.hlen(this.poolKey);
      
      return {
        totalUTXOs: utxoCount,
        totalAmount: parseInt(stats?.totalAmount || 0),
        availableUTXOs: parseInt(stats?.availableUTXOs || 0),
        reservedUTXOs: parseInt(stats?.reservedUTXOs || 0),
        lastUpdated: stats?.lastUpdated || null
      };
    } catch (error) {
      logger.logError(error, { action: 'getPoolStats' });
      return {
        totalUTXOs: 0,
        totalAmount: 0,
        availableUTXOs: 0,
        reservedUTXOs: 0,
        lastUpdated: null
      };
    }
  }

  // Update pool statistics
  async updatePoolStats(action, amount) {
    try {
      const stats = await redisUtils.hgetall(this.poolStatsKey) || {};
      
      if (action === 'add') {
        stats.totalAmount = (parseInt(stats.totalAmount || 0) + amount).toString();
        stats.availableUTXOs = (parseInt(stats.availableUTXOs || 0) + 1).toString();
      } else if (action === 'remove') {
        stats.totalAmount = Math.max(0, parseInt(stats.totalAmount || 0) - amount).toString();
        stats.availableUTXOs = Math.max(0, parseInt(stats.availableUTXOs || 0) - 1).toString();
      }
      
      stats.lastUpdated = new Date().toISOString();
      
      await redisUtils.hmset(this.poolStatsKey, stats);
    } catch (error) {
      logger.logError(error, { action: 'updatePoolStats' });
    }
  }

  // Sync wallet UTXOs to pool (requires wallet service to pass UTXOs)
  async syncWalletUTXOs(walletId, userId, currentUTXOs) {
    try {
      if (!currentUTXOs) {
        throw new ValidationError('UTXOs must be provided');
      }

      const results = {
        added: [],
        removed: [],
        unchanged: []
      };

      // Get existing pool UTXOs for this wallet
      const walletUTXOKeys = await redisUtils.smembers(`${this.poolByWalletKey}:${walletId}`);
      const existingUTXOs = new Map();

      for (const key of walletUTXOKeys) {
        const utxoData = await redisUtils.hget(this.poolKey, key);
        if (utxoData) {
          existingUTXOs.set(key, JSON.parse(utxoData));
        }
      }

      // Check each current UTXO
      for (const utxo of currentUTXOs) {
        const utxoKey = `${utxo.tx_hash}:${utxo.tx_pos}`;
        
        if (existingUTXOs.has(utxoKey)) {
          // UTXO already in pool
          existingUTXOs.delete(utxoKey);
          results.unchanged.push(utxoKey);
        } else {
          // New UTXO, add to pool
          if (utxo.value >= this.minPoolAmount) {
            try {
              await this.addUTXOToPool(utxo, walletId, userId);
              results.added.push(utxoKey);
            } catch (error) {
              logger.logError(error, { action: 'syncWalletUTXOs:add', utxoKey });
            }
          }
        }
      }

      // Remove UTXOs that no longer exist
      for (const [utxoKey, utxo] of existingUTXOs) {
        try {
          await this.removeUTXOFromPool(utxoKey);
          results.removed.push(utxoKey);
        } catch (error) {
          logger.logError(error, { action: 'syncWalletUTXOs:remove', utxoKey });
        }
      }

      logger.info('Wallet UTXOs synced to pool', {
        walletId,
        added: results.added.length,
        removed: results.removed.length,
        unchanged: results.unchanged.length
      });

      return results;
    } catch (error) {
      logger.logError(error, { action: 'syncWalletUTXOs', walletId });
      throw error;
    }
  }

  // Get available UTXOs from pool
  async getAvailableUTXOs(limit = 100, minAmount = null) {
    try {
      const utxos = [];
      let utxoKeys;

      if (minAmount) {
        utxoKeys = await redisUtils.zrangebyscore(
          this.poolByAmountKey,
          minAmount,
          '+inf',
          'LIMIT',
          0,
          limit
        );
      } else {
        utxoKeys = await redisUtils.zrevrange(this.poolByAmountKey, 0, limit - 1);
      }

      for (const key of utxoKeys) {
        const utxoData = await redisUtils.hget(this.poolKey, key);
        if (utxoData) {
          const utxo = JSON.parse(utxoData);
          if (utxo.status === 'available') {
            utxos.push(utxo);
          }
        }
      }

      return utxos;
    } catch (error) {
      logger.logError(error, { action: 'getAvailableUTXOs' });
      return [];
    }
  }

  // Reserve UTXOs
  async reserveUTXOs(utxoKeys, reservationId) {
    try {
      const reserved = [];

      for (const utxoKey of utxoKeys) {
        const utxoData = await redisUtils.hget(this.poolKey, utxoKey);
        if (!utxoData) continue;

        const utxo = JSON.parse(utxoData);
        
        if (utxo.status !== 'available') {
          throw new ValidationError(`UTXO ${utxoKey} is not available`);
        }

        utxo.status = 'reserved';
        utxo.reservedAt = new Date().toISOString();
        utxo.reservationId = reservationId;

        await redisUtils.hset(this.poolKey, utxoKey, JSON.stringify(utxo));
        reserved.push(utxo);
      }

      return reserved;
    } catch (error) {
      logger.logError(error, { action: 'reserveUTXOs' });
      throw error;
    }
  }

  // Release reserved UTXOs
  async releaseReservedUTXOs(utxoKeys) {
    try {
      const released = [];

      for (const utxoKey of utxoKeys) {
        const utxoData = await redisUtils.hget(this.poolKey, utxoKey);
        if (!utxoData) continue;

        const utxo = JSON.parse(utxoData);
        
        if (utxo.status === 'reserved') {
          utxo.status = 'available';
          delete utxo.reservedAt;
          delete utxo.reservationId;

          await redisUtils.hset(this.poolKey, utxoKey, JSON.stringify(utxo));
          released.push(utxoKey);
        }
      }

      return released;
    } catch (error) {
      logger.logError(error, { action: 'releaseReservedUTXOs' });
      throw error;
    }
  }
}

module.exports = new UTXOPoolService();
