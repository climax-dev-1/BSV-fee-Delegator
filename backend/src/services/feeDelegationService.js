const bsv = require('bsv');
const { v4: uuidv4 } = require('uuid');
const { utils: redisUtils } = require('../config/redis');
const logger = require('../utils/logger');
const walletService = require('./walletService');
const whatsOnChainService = require('./whatsOnChainService');
const transactionBroadcastService = require('./transactionBroadcastService');
const { 
  ValidationError, 
  BSVError, 
  NotFoundError 
} = require('../middleware/errorHandler');

class FeeDelegationService {
  constructor() {
    this.network = process.env.BSV_NETWORK === 'testnet' ? bsv.Networks.testnet : bsv.Networks.mainnet;
    this.feeRate = parseFloat(process.env.BSV_FEE_RATE) || 0.5; // satoshis per byte
    this.minFeeAmount = 1; // minimum fee in satoshis
    this.maxFeeAmount = 100000; // maximum fee in satoshis (1000 sats)
    this.delegatorPrivateKey = process.env.BSV_PRIVATE_KEY;
  }

  // Calculate transaction fee
  calculateTransactionFee(txSize, feeRate = null) {
    const rate = feeRate || this.feeRate;
    const fee = Math.ceil(txSize * rate);
    return Math.max(this.minFeeAmount, Math.min(this.maxFeeAmount, fee));
  }

  // Estimate transaction size
  estimateTransactionSize(inputCount, outputCount) {
    // Base transaction size: 10 bytes
    // Each input: ~148 bytes (32 + 4 + 1 + 107 + 4)
    // Each output: ~34 bytes (8 + 1 + 25)
    const baseSize = 10;
    const inputSize = inputCount * 148;
    const outputSize = outputCount * 34;
    
    return baseSize + inputSize + outputSize;
  }

  // Create fee delegation request
  async createFeeDelegationRequest(userId, transactionData) {
    try {
      const {
        walletId,
        outputs,
        feeRate,
        metadata = {}
      } = transactionData;

      // Validate inputs
      if (!walletId || !outputs || !Array.isArray(outputs) || outputs.length === 0) {
        throw new ValidationError('Invalid transaction data');
      }

      // Validate outputs
      for (const output of outputs) {
        if (!output.address || !output.amount || output.amount <= 0) {
          throw new ValidationError('Invalid output data');
        }
      }

      // Get user wallet
      const wallet = await walletService.getWallet(walletId, userId);
      if (!wallet) {
        throw new NotFoundError('Wallet not found');
      }

      // Get wallet UTXOs
      const utxos = await walletService.getWalletUTXOs(walletId);
      if (!utxos || utxos.length === 0) {
        throw new BSVError('No UTXOs available', 'INSUFFICIENT_FUNDS');
      }

      // Calculate total output amount
      const totalOutputAmount = outputs.reduce((sum, output) => sum + output.amount, 0);

      // Select UTXOs for the transaction
      const selectedUTXOs = this.selectUTXOs(utxos, totalOutputAmount);
      const totalInputAmount = selectedUTXOs.reduce((sum, utxo) => sum + utxo.value, 0);

      if (totalInputAmount < totalOutputAmount) {
        throw new BSVError('Insufficient funds', 'INSUFFICIENT_FUNDS');
      }

      // Estimate transaction size and fee
      const estimatedSize = this.estimateTransactionSize(selectedUTXOs.length, outputs.length + 1); // +1 for change
      const estimatedFee = this.calculateTransactionFee(estimatedSize, feeRate);

      // Check if user has enough funds including fee
      if (totalInputAmount < totalOutputAmount + estimatedFee) {
        throw new BSVError('Insufficient funds for transaction and fee', 'INSUFFICIENT_FUNDS');
      }

      // Create fee delegation request
      const requestId = uuidv4();
      const feeDelegationRequest = {
        id: requestId,
        userId,
        walletId,
        status: 'pending',
        outputs,
        selectedUTXOs,
        totalInputAmount,
        totalOutputAmount,
        estimatedFee,
        estimatedSize,
        feeRate: feeRate || this.feeRate,
        metadata,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString() // 30 minutes
      };

      // Store the request
      await redisUtils.setex(`fee_delegation:${requestId}`, 1800, feeDelegationRequest); // 30 minutes
      await redisUtils.sadd(`user:${userId}:fee_requests`, requestId);

      logger.logTransaction(requestId, 'fee_delegation_request_created', {
        userId,
        walletId,
        totalOutputAmount,
        estimatedFee
      });

      return feeDelegationRequest;
    } catch (error) {
      logger.logError(error, { action: 'createFeeDelegationRequest', userId });
      throw error;
    }
  }

  // Process fee delegation request
  async processFeeDelegationRequest(requestId, userSignedTx = null) {
    try {
      const request = await redisUtils.get(`fee_delegation:${requestId}`);
      if (!request) {
        throw new NotFoundError('Fee delegation request not found or expired');
      }

      if (request.status !== 'pending') {
        throw new ValidationError('Request already processed');
      }

      // Check if request has expired
      if (new Date() > new Date(request.expiresAt)) {
        request.status = 'expired';
        await redisUtils.setex(`fee_delegation:${requestId}`, 1800, request);
        throw new ValidationError('Request has expired');
      }

      let transaction;

      if (userSignedTx) {
        // User provided a signed transaction
        transaction = new bsv.Transaction(userSignedTx);
      } else {
        // Build transaction from request data
        transaction = await this.buildTransaction(request);
      }

      // Validate transaction
      await this.validateTransaction(transaction, request);

      // Add fee payment input and output
      const finalTransaction = await this.addFeePayment(transaction, request);

      // Broadcast transaction
      const txid = await this.broadcastTransaction(finalTransaction);

      // Update request status
      request.status = 'completed';
      request.txid = txid;
      request.finalTransaction = finalTransaction.toString();
      request.completedAt = new Date().toISOString();
      request.updatedAt = new Date().toISOString();

      await redisUtils.setex(`fee_delegation:${requestId}`, 3600, request); // Keep for 1 hour

      logger.logTransaction(txid, 'fee_delegation_completed', {
        requestId,
        userId: request.userId,
        fee: request.estimatedFee
      });

      return {
        txid,
        status: 'completed',
        fee: request.estimatedFee,
        transaction: finalTransaction.toString()
      };
    } catch (error) {
      // Update request status on error
      try {
        const request = await redisUtils.get(`fee_delegation:${requestId}`);
        if (request) {
          request.status = 'failed';
          request.error = error.message;
          request.updatedAt = new Date().toISOString();
          await redisUtils.setex(`fee_delegation:${requestId}`, 1800, request);
        }
      } catch (updateError) {
        logger.logError(updateError, { action: 'updateFailedRequest' });
      }

      logger.logError(error, { action: 'processFeeDelegationRequest', requestId });
      throw error;
    }
  }

  // Build transaction from request data
  async buildTransaction(request) {
    try {
      const transaction = new bsv.Transaction();

      // Add inputs
      for (const utxo of request.selectedUTXOs) {
        transaction.from({
          txId: utxo.tx_hash,
          outputIndex: utxo.tx_pos,
          address: utxo.address,
          script: bsv.Script.buildPublicKeyHashOut(utxo.address).toHex(),
          satoshis: utxo.value
        });
      }

      // Add outputs
      for (const output of request.outputs) {
        transaction.to(output.address, output.amount);
      }

      // Add change output if needed
      const totalInput = request.totalInputAmount;
      const totalOutput = request.totalOutputAmount;
      const fee = request.estimatedFee;
      const change = totalInput - totalOutput - fee;

      if (change > 16) { // Dust limit
        // Generate change address from wallet
        const wallet = await walletService.getWallet(request.walletId, request.userId);
        const changeAddress = await walletService.generateNewAddress(request.walletId, true);
        transaction.to(changeAddress.address, change);
      }

      return transaction;
    } catch (error) {
      logger.logError(error, { action: 'buildTransaction' });
      throw new BSVError('Failed to build transaction');
    }
  }

  // Validate transaction
  async validateTransaction(transaction, request) {
    try {
      // Check transaction inputs match request
      if (transaction.inputs.length !== request.selectedUTXOs.length) {
        throw new ValidationError('Transaction inputs do not match request');
      }

      // Check transaction outputs
      const txOutputs = transaction.outputs;
      let matchedOutputs = 0;

      for (const requestOutput of request.outputs) {
        const matchingOutput = txOutputs.find(output => 
          output.script.toAddress(this.network).toString() === requestOutput.address &&
          output.satoshis === requestOutput.amount
        );

        if (matchingOutput) {
          matchedOutputs++;
        }
      }

      if (matchedOutputs !== request.outputs.length) {
        throw new ValidationError('Transaction outputs do not match request');
      }

      // Validate transaction size
      const actualSize = transaction.toString().length / 2;
      if (Math.abs(actualSize - request.estimatedSize) > 50) {
        logger.info('Transaction size variance', {
          estimated: request.estimatedSize,
          actual: actualSize
        });
      }

      return true;
    } catch (error) {
      logger.logError(error, { action: 'validateTransaction' });
      throw error;
    }
  }

  // Add fee payment to transaction
  async addFeePayment(transaction, request) {
    try {
      if (!this.delegatorPrivateKey) {
        throw new BSVError('Fee delegator private key not configured');
      }

      const delegatorKey = new bsv.PrivateKey(this.delegatorPrivateKey, this.network);
      const delegatorAddress = delegatorKey.toAddress(this.network);

      // Get delegator UTXOs
      const delegatorUTXOs = await whatsOnChainService.getAddressUTXOs(delegatorAddress.toString());
      
      if (!delegatorUTXOs || delegatorUTXOs.length === 0) {
        throw new BSVError('Fee delegator has no UTXOs available');
      }

      // Select UTXO for fee payment
      const feeUTXO = delegatorUTXOs.find(utxo => utxo.value >= request.estimatedFee + 16); // fee + dust
      
      if (!feeUTXO) {
        throw new BSVError('Fee delegator has insufficient funds');
      }

      // Add fee payment input
      transaction.from({
        txId: feeUTXO.tx_hash,
        outputIndex: feeUTXO.tx_pos,
        address: delegatorAddress.toString(),
        script: bsv.Script.buildPublicKeyHashOut(delegatorAddress).toHex(),
        satoshis: feeUTXO.value
      });

      // Add change output for delegator if needed
      const delegatorChange = feeUTXO.value - request.estimatedFee;
      if (delegatorChange > 16) {
        transaction.to(delegatorAddress, delegatorChange);
      }

      // Set transaction fee
      transaction.fee(request.estimatedFee);

      // Sign the fee payment input
      transaction.sign(delegatorKey);

      return transaction;
    } catch (error) {
      logger.logError(error, { action: 'addFeePayment' });
      throw error;
    }
  }

  // Broadcast transaction
  async broadcastTransaction(transaction) {
    try {
      const txHex = transaction.toString();
      
      // Use transaction broadcast service to handle UTXO pool updates
      const result = await transactionBroadcastService.broadcastTransaction(txHex, {
        type: 'fee_delegation',
        fee: transaction.getFee()
      });

      return result.txid;
    } catch (error) {
      logger.logError(error, { action: 'broadcastTransaction' });
      throw new BSVError('Failed to broadcast transaction');
    }
  }

  // Select UTXOs for transaction
  selectUTXOs(utxos, targetAmount) {
    // Sort UTXOs by value (largest first)
    const sortedUTXOs = utxos.sort((a, b) => b.value - a.value);
    
    const selectedUTXOs = [];
    let totalAmount = 0;

    for (const utxo of sortedUTXOs) {
      selectedUTXOs.push(utxo);
      totalAmount += utxo.value;

      if (totalAmount >= targetAmount) {
        break;
      }
    }

    return selectedUTXOs;
  }

  // Get fee delegation request
  async getFeeDelegationRequest(requestId, userId) {
    try {
      const request = await redisUtils.get(`fee_delegation:${requestId}`);
      if (!request) {
        throw new NotFoundError('Fee delegation request not found');
      }

      if (request.userId !== userId) {
        throw new ValidationError('Access denied');
      }

      return request;
    } catch (error) {
      logger.logError(error, { action: 'getFeeDelegationRequest', requestId, userId });
      throw error;
    }
  }

  // Get user's fee delegation requests
  async getUserFeeDelegationRequests(userId, limit = 50, offset = 0) {
    try {
      const requestIds = await redisUtils.smembers(`user:${userId}:fee_requests`);
      const requests = [];

      for (const requestId of requestIds.slice(offset, offset + limit)) {
        try {
          const request = await redisUtils.get(`fee_delegation:${requestId}`);
          if (request) {
            // Remove sensitive data
            const { selectedUTXOs, ...publicRequest } = request;
            requests.push(publicRequest);
          }
        } catch (error) {
          logger.logError(error, { action: 'getUserFeeDelegationRequests', requestId });
        }
      }

      // Sort by creation date (newest first)
      requests.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      return {
        requests,
        total: requestIds.length,
        limit,
        offset
      };
    } catch (error) {
      logger.logError(error, { action: 'getUserFeeDelegationRequests', userId });
      throw error;
    }
  }

  // Cancel fee delegation request
  async cancelFeeDelegationRequest(requestId, userId) {
    try {
      const request = await redisUtils.get(`fee_delegation:${requestId}`);
      if (!request) {
        throw new NotFoundError('Fee delegation request not found');
      }

      if (request.userId !== userId) {
        throw new ValidationError('Access denied');
      }

      if (request.status !== 'pending') {
        throw new ValidationError('Cannot cancel non-pending request');
      }

      // Update request status
      request.status = 'cancelled';
      request.cancelledAt = new Date().toISOString();
      request.updatedAt = new Date().toISOString();

      await redisUtils.setex(`fee_delegation:${requestId}`, 1800, request);

      logger.logTransaction(requestId, 'fee_delegation_cancelled', { userId });

      return { message: 'Fee delegation request cancelled successfully' };
    } catch (error) {
      logger.logError(error, { action: 'cancelFeeDelegationRequest', requestId, userId });
      throw error;
    }
  }

  // Get fee estimation
  async getFeeEstimation(inputCount, outputCount, feeRate = null) {
    try {
      const estimatedSize = this.estimateTransactionSize(inputCount, outputCount);
      const estimatedFee = this.calculateTransactionFee(estimatedSize, feeRate);

      return {
        estimatedSize,
        estimatedFee,
        feeRate: feeRate || this.feeRate,
        minFee: this.minFeeAmount,
        maxFee: this.maxFeeAmount
      };
    } catch (error) {
      logger.logError(error, { action: 'getFeeEstimation' });
      throw error;
    }
  }

  // Get delegator status
  async getDelegatorStatus() {
    try {
      if (!this.delegatorPrivateKey) {
        return {
          status: 'not_configured',
          message: 'Fee delegator private key not configured'
        };
      }

      const delegatorKey = new bsv.PrivateKey(this.delegatorPrivateKey, this.network);
      const delegatorAddress = delegatorKey.toAddress(this.network);

      // Get delegator balance
      const balance = await whatsOnChainService.getAddressBalance(delegatorAddress.toString());

      return {
        status: 'active',
        address: delegatorAddress.toString(),
        balance: balance.confirmed,
        unconfirmedBalance: balance.unconfirmed,
        network: this.network.name
      };
    } catch (error) {
      logger.logError(error, { action: 'getDelegatorStatus' });
      return {
        status: 'error',
        message: error.message
      };
    }
  }
}

module.exports = new FeeDelegationService();
