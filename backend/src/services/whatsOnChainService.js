const axios = require('axios');
const { utils: redisUtils } = require('../config/redis');
const logger = require('../utils/logger');
const { NetworkError, BSVError } = require('../middleware/errorHandler');

class WhatsOnChainService {
  constructor() {
    this.baseURL = process.env.WHATSONCHAIN_BASE_URL || 'https://api.whatsonchain.com/v1/bsv';
    this.network = process.env.BSV_NETWORK === 'testnet' ? 'test' : 'main';
    
    this.client = axios.create({
      baseURL: `${this.baseURL}/${this.network}`,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json'
      }
    });

    // Request interceptor for logging
    this.client.interceptors.request.use(
      (config) => {
        logger.info('WhatsOnChain API Request', {
          method: config.method,
          url: config.url,
          params: config.params
        });
        return config;
      },
      (error) => {
        logger.logError(error, { service: 'whatsOnChain', type: 'request' });
        return Promise.reject(error);
      }
    );

    // Response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => {
        logger.info('WhatsOnChain API Response', {
          status: response.status,
          url: response.config.url
        });
        return response;
      },
      (error) => {
        logger.logError(error, { 
          service: 'whatsOnChain', 
          type: 'response',
          status: error.response?.status,
          data: error.response?.data
        });
        
        if (error.response?.status === 429) {
          throw new NetworkError('Rate limit exceeded');
        } else if (error.response?.status >= 500) {
          throw new NetworkError('WhatsOnChain service unavailable');
        } else if (error.response?.status === 404) {
          throw new BSVError('Resource not found', 'RESOURCE_NOT_FOUND');
        }
        
        throw new NetworkError('WhatsOnChain API error');
      }
    );
  }

  // Get blockchain info
  async getChainInfo() {
    try {
      const cacheKey = 'woc:chaininfo';
      const cached = await redisUtils.get(cacheKey);
      
      if (cached) {
        return cached;
      }

      const response = await this.client.get('/chain/info');
      const chainInfo = response.data;

      // Cache for 1 minute
      await redisUtils.setex(cacheKey, 60, chainInfo);

      return chainInfo;
    } catch (error) {
      logger.logError(error, { action: 'getChainInfo' });
      throw error;
    }
  }

  // Get address information
  async getAddressInfo(address) {
    try {
      const cacheKey = `woc:address:${address}`;
      const cached = await redisUtils.get(cacheKey);
      
      if (cached) {
        return cached;
      }

      const response = await this.client.get(`/address/${address}/info`);
      const addressInfo = response.data;

      // Cache for 30 seconds
      await redisUtils.setex(cacheKey, 30, addressInfo);

      return addressInfo;
    } catch (error) {
      logger.logError(error, { action: 'getAddressInfo', address });
      throw error;
    }
  }

  // Get address balance
  async getAddressBalance(address) {
    try {
      const cacheKey = `woc:balance:${address}`;
      const cached = await redisUtils.get(cacheKey);
      
      if (cached) {
        return cached;
      }

      const response = await this.client.get(`/address/${address}/balance`);
      const balance = response.data.confirmed;

      // Cache for 30 seconds
      await redisUtils.setex(cacheKey, 30, balance);

      return balance;
    } catch (error) {
      logger.logError(error, { action: 'getAddressBalance', address });
      throw error;
    }
  }

  async getAddressUnconfirmedBalance(address) {
    try {
      const cacheKey = `woc:unconfirmedBalance:${address}`;
      const cached = await redisUtils.get(cacheKey);
      
      if (cached) {
        return cached;
      }

      const response = await this.client.get(`/address/${address}/unconfirmed/balance`);
      const balance = response.data.unconfirmed;


      // Cache for 30 seconds
      await redisUtils.setex(cacheKey, 30, balance);

      console.log("Unconfirmed Balance : ", balance);

      return balance;
    } catch (error) {
      logger.logError(error, { action: 'getAddressBalance', address });
      throw error;
    }
  }

  // Get address transaction history
  async getAddressHistory(address, limit = 50, offset = 0) {
    try {
      const cacheKey = `woc:history:${address}:${limit}:${offset}`;
      const cached = await redisUtils.get(cacheKey);
      
      if (cached) {
        return cached;
      }

      const response = await this.client.get(`/address/${address}/history`, {
        params: { limit, offset }
      });
      const history = response.data;

      // Cache for 1 minute
      await redisUtils.setex(cacheKey, 60, history);

      return history;
    } catch (error) {
      logger.logError(error, { action: 'getAddressHistory', address });
      throw error;
    }
  }

  // Get address UTXOs
  async getAddressUTXOs(address) {
    try {
      const cacheKey = `woc:utxos:${address}`;
      const cached = await redisUtils.get(cacheKey);
      
      if (cached) {
        return cached;
      }

      const response = await this.client.get(`/address/${address}/unspent`);
      const utxos = response.data;

      // Cache for 30 seconds
      await redisUtils.setex(cacheKey, 30, utxos);

      return utxos;
    } catch (error) {
      logger.logError(error, { action: 'getAddressUTXOs', address });
      throw error;
    }
  }

  // Get transaction details
  async getTransaction(txid) {
    try {
      const cacheKey = `woc:tx:${txid}`;
      const cached = await redisUtils.get(cacheKey);
      
      if (cached) {
        return cached;
      }

      const response = await this.client.get(`/tx/${txid}`);
      const transaction = response.data;

      // Cache confirmed transactions for longer
      const cacheTime = transaction.confirmations > 0 ? 3600 : 60; // 1 hour vs 1 minute
      await redisUtils.setex(cacheKey, cacheTime, transaction);

      return transaction;
    } catch (error) {
      logger.logError(error, { action: 'getTransaction', txid });
      throw error;
    }
  }

  // Get transaction hex
  async getTransactionHex(txid) {
    try {
      const cacheKey = `woc:txhex:${txid}`;
      const cached = await redisUtils.get(cacheKey);
      
      if (cached) {
        return cached;
      }

      const response = await this.client.get(`/tx/${txid}/hex`);
      const hex = response.data;

      // Cache for 1 hour
      await redisUtils.setex(cacheKey, 3600, hex);

      return hex;
    } catch (error) {
      logger.logError(error, { action: 'getTransactionHex', txid });
      throw error;
    }
  }

  // Get block information
  async getBlock(blockHash) {
    try {
      const cacheKey = `woc:block:${blockHash}`;
      const cached = await redisUtils.get(cacheKey);
      
      if (cached) {
        return cached;
      }

      const response = await this.client.get(`/block/${blockHash}`);
      const block = response.data;

      // Cache blocks for 1 hour
      await redisUtils.setex(cacheKey, 3600, block);

      return block;
    } catch (error) {
      logger.logError(error, { action: 'getBlock', blockHash });
      throw error;
    }
  }

  // Get block by height
  async getBlockByHeight(height) {
    try {
      const cacheKey = `woc:blockheight:${height}`;
      const cached = await redisUtils.get(cacheKey);
      
      if (cached) {
        return cached;
      }

      const response = await this.client.get(`/block/height/${height}`);
      const block = response.data;

      // Cache blocks for 1 hour
      await redisUtils.setex(cacheKey, 3600, block);

      return block;
    } catch (error) {
      logger.logError(error, { action: 'getBlockByHeight', height });
      throw error;
    }
  }

  // Broadcast transaction
  async broadcastTransaction(txHex) {
    try {
      const response = await this.client.post('/tx/raw', {
        txhex: txHex
      });

      const txid = response.data;

      logger.logTransaction(txid, 'broadcast', {
        service: 'whatsOnChain'
      });

      return txid;
    } catch (error) {
      logger.logError(error, { action: 'broadcastTransaction' });
      
      if (error.response?.data?.message) {
        throw new BSVError(error.response.data.message, 'BROADCAST_ERROR');
      }
      
      throw error;
    }
  }

  // Get mempool information
  async getMempoolInfo() {
    try {
      const cacheKey = 'woc:mempool';
      const cached = await redisUtils.get(cacheKey);
      
      if (cached) {
        return cached;
      }

      const response = await this.client.get('/mempool/info');
      const mempoolInfo = response.data;

      // Cache for 30 seconds
      await redisUtils.setex(cacheKey, 30, mempoolInfo);

      return mempoolInfo;
    } catch (error) {
      logger.logError(error, { action: 'getMempoolInfo' });
      throw error;
    }
  }

  // Get fee quotes
  async getFeeQuotes() {
    try {
      const cacheKey = 'woc:fees';
      const cached = await redisUtils.get(cacheKey);
      
      if (cached) {
        return cached;
      }

      const response = await this.client.get('/fee/quotes');
      const feeQuotes = response.data;

      // Cache for 5 minutes
      await redisUtils.setex(cacheKey, 300, feeQuotes);

      return feeQuotes;
    } catch (error) {
      logger.logError(error, { action: 'getFeeQuotes' });
      throw error;
    }
  }

  // Search for transactions
  async searchTransactions(query, limit = 50, offset = 0) {
    try {
      const response = await this.client.get('/search/txs', {
        params: { q: query, limit, offset }
      });

      return response.data;
    } catch (error) {
      logger.logError(error, { action: 'searchTransactions', query });
      throw error;
    }
  }

  // Get exchange rates
  async getExchangeRates() {
    try {
      const cacheKey = 'woc:rates';
      const cached = await redisUtils.get(cacheKey);
      
      if (cached) {
        return cached;
      }

      const response = await this.client.get('/exchangerate');
      const rates = response.data;

      // Cache for 5 minutes
      await redisUtils.setex(cacheKey, 300, rates);

      return rates;
    } catch (error) {
      logger.logError(error, { action: 'getExchangeRates' });
      throw error;
    }
  }

  // Bulk address lookup
  async bulkAddressLookup(addresses) {
    try {
      if (!Array.isArray(addresses) || addresses.length === 0) {
        throw new BSVError('Invalid addresses array');
      }

      const response = await this.client.post('/addresses/info', {
        addresses
      });

      return response.data;
    } catch (error) {
      logger.logError(error, { action: 'bulkAddressLookup' });
      throw error;
    }
  }

  // Get transaction merkle proof
  async getTransactionMerkleProof(txid) {
    try {
      const cacheKey = `woc:merkle:${txid}`;
      const cached = await redisUtils.get(cacheKey);
      
      if (cached) {
        return cached;
      }

      const response = await this.client.get(`/tx/${txid}/proof`);
      const proof = response.data;

      // Cache merkle proofs for 1 hour
      await redisUtils.setex(cacheKey, 3600, proof);

      return proof;
    } catch (error) {
      logger.logError(error, { action: 'getTransactionMerkleProof', txid });
      throw error;
    }
  }

  // Clear cache for address
  async clearAddressCache(address) {
    try {
      const keys = [
        `woc:address:${address}`,
        `woc:balance:${address}`,
        `woc:utxos:${address}`,
        `woc:history:${address}:*`
      ];

      for (const key of keys) {
        if (key.includes('*')) {
          // Handle wildcard keys
          const pattern = key.replace('*', '');
          // In a real implementation, you'd use SCAN to find matching keys
          continue;
        }
        await redisUtils.del(key);
      }

      logger.info('Address cache cleared', { address });
    } catch (error) {
      logger.logError(error, { action: 'clearAddressCache', address });
    }
  }

  // Health check
  async healthCheck() {
    try {
      const response = await this.client.get('/chain/info');
      return {
        status: 'healthy',
        network: this.network,
        blockHeight: response.data.blocks
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message
      };
    }
  }
}

module.exports = new WhatsOnChainService();
