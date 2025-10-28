const bsv = require('bsv');
const { utils: redisUtils } = require('../config/redis');
const logger = require('../utils/logger');
const whatsOnChainService = require('./whatsOnChainService');
const utxoPoolService = require('./utxoPoolService');
const { 
  ValidationError, 
  BSVError 
} = require('../middleware/errorHandler');

class TransactionBroadcastService {
  constructor() {
    this.network = process.env.BSV_NETWORK === 'testnet' ? bsv.Networks.testnet : bsv.Networks.mainnet;
  }

  // Broadcast transaction and update UTXO pool
  async broadcastTransaction(txHex, metadata = {}) {
    try {
      // Parse transaction to get inputs and outputs
      const transaction = new bsv.Transaction(txHex);
      
      // Broadcast to network
      const txid = await whatsOnChainService.broadcastTransaction(txHex);
      
      logger.logTransaction(txid, 'transaction_broadcast', {
        size: txHex.length / 2,
        inputCount: transaction.inputs.length,
        outputCount: transaction.outputs.length,
        ...metadata
      });

      // Update UTXO pool
      await this.updateUTXOPool(transaction, txid, metadata);

      return {
        txid,
        inputs: transaction.inputs.length,
        outputs: transaction.outputs.length
      };
    } catch (error) {
      logger.logError(error, { action: 'broadcastTransaction' });
      throw new BSVError('Failed to broadcast transaction: ' + error.message);
    }
  }

  // Update UTXO pool after transaction
  async updateUTXOPool(transaction, txid, metadata = {}) {
    try {
      // Remove spent UTXOs from pool
      for (const input of transaction.inputs) {
        const utxoKey = `${input.prevTxId.toString('hex')}:${input.outputIndex}`;
        try {
          await utxoPoolService.removeUTXOFromPool(utxoKey);
          logger.logTransaction(utxoKey, 'utxo_spent', { txid });
        } catch (poolError) {
          logger.logError(poolError, { 
            action: 'removeSpentUTXO', 
            utxoKey,
            txid 
          });
        }
      }

      // Add new UTXOs to pool if they belong to our wallets
      for (let i = 0; i < transaction.outputs.length; i++) {
        const output = transaction.outputs[i];
        
        // Skip if output is OP_RETURN or unspendable
        if (output.script.isDataOut() || output.script.isUnspendable()) {
          continue;
        }

        try {
          const address = output.script.toAddress(this.network).toString();
          
          // Check if address belongs to any of our wallets
          const addressMapping = await redisUtils.get(`address:${address}`);
          if (addressMapping) {
            const newUTXO = {
              tx_hash: txid,
              tx_pos: i,
              value: output.satoshis,
              address: address
            };

            await utxoPoolService.addUTXOToPool(
              newUTXO, 
              addressMapping.walletId, 
              addressMapping.userId
            );

            logger.logTransaction(txid, 'utxo_added_to_pool', {
              address,
              value: output.satoshis,
              walletId: addressMapping.walletId
            });
          }
        } catch (poolError) {
          logger.logError(poolError, { 
            action: 'addNewUTXOToPool', 
            txid,
            outputIndex: i 
          });
        }
      }
    } catch (error) {
      logger.logError(error, { 
        action: 'updateUTXOPool', 
        txid 
      });
    }
  }

  // Monitor incoming transactions for wallet addresses
  async monitorIncomingTransaction(txid, walletId = null) {
    try {
      // Get transaction details
      const txDetails = await whatsOnChainService.getTransaction(txid);
      
      if (!txDetails || !txDetails.vout) {
        throw new BSVError('Invalid transaction details');
      }

      // Check outputs for our addresses
      for (let i = 0; i < txDetails.vout.length; i++) {
        const output = txDetails.vout[i];
        
        if (!output.scriptPubKey || !output.scriptPubKey.addresses) {
          continue;
        }

        for (const address of output.scriptPubKey.addresses) {
          // Check if address belongs to any of our wallets
          const addressMapping = await redisUtils.get(`address:${address}`);
          
          if (addressMapping && (!walletId || addressMapping.walletId === walletId)) {
            const newUTXO = {
              tx_hash: txid,
              tx_pos: i,
              value: Math.round(output.value * 100000000), // Convert BTC to satoshis
              address: address
            };

            try {
              await utxoPoolService.addUTXOToPool(
                newUTXO, 
                addressMapping.walletId, 
                addressMapping.userId
              );

              logger.logTransaction(txid, 'incoming_utxo_added', {
                address,
                value: newUTXO.value,
                walletId: addressMapping.walletId
              });
            } catch (poolError) {
              logger.logError(poolError, { 
                action: 'addIncomingUTXOToPool', 
                txid,
                address 
              });
            }
          }
        }
      }
    } catch (error) {
      logger.logError(error, { 
        action: 'monitorIncomingTransaction', 
        txid 
      });
      throw error;
    }
  }

  // Batch update UTXO pool for multiple transactions
  async batchUpdateUTXOPool(transactions) {
    const results = {
      processed: 0,
      failed: 0,
      errors: []
    };

    for (const tx of transactions) {
      try {
        await this.monitorIncomingTransaction(tx.txid, tx.walletId);
        results.processed++;
      } catch (error) {
        results.failed++;
        results.errors.push({
          txid: tx.txid,
          error: error.message
        });
      }
    }

    return results;
  }
}

module.exports = new TransactionBroadcastService();
