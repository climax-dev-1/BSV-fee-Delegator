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
        walletId, // sender wallet
        delegatorWalletId, // optional: fee payer wallet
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

      // Validate delegator wallet ownership if provided
      if (delegatorWalletId) {
        const delegatorWallet = await walletService.getWallet(delegatorWalletId, userId);
        if (!delegatorWallet) {
          throw new NotFoundError('Delegator wallet not found or access denied');
        }
      }

      // Get wallet UTXOs
      const utxos = await walletService.getWalletUTXOs(walletId);
      if (!utxos || utxos.length === 0) {
        throw new BSVError('No UTXOs available', 'INSUFFICIENT_FUNDS');
      }

      // Calculate total output amount
      const totalOutputAmount = outputs.reduce((sum, output) => sum + output.amount, 0);

      // Calculate total available funds
      const totalAvailable = utxos.reduce((sum, utxo) => sum + utxo.value, 0);

      logger.info('Fee delegation request validation', {
        walletId,
        delegatorWalletId,
        totalOutputAmount,
        totalAvailable,
        utxoCount: utxos.length,
        hasDelegator: !!delegatorWalletId
      });

      // Determine target amount and validate funds
      let targetAmount;
      let estimatedFee;
      let estimatedSize;

      if (delegatorWalletId) {
        // Delegator pays fee, sender only needs to cover outputs
        targetAmount = totalOutputAmount;
        
        if (totalAvailable < totalOutputAmount) {
          throw new BSVError(
            `Insufficient funds for outputs. Available: ${totalAvailable} sats, Required: ${totalOutputAmount} sats`,
            'INSUFFICIENT_FUNDS'
          );
        }
        
        // Estimate fee for the request (delegator will pay this)
        const initialEstimatedSize = this.estimateTransactionSize(utxos.length, outputs.length + 1);
        estimatedFee = this.calculateTransactionFee(initialEstimatedSize, feeRate);
      } else {
        // Sender pays both outputs and fee
        // Estimate fee with all UTXOs first to get maximum possible fee
        const maxEstimatedSize = this.estimateTransactionSize(utxos.length, outputs.length + 1);
        const maxEstimatedFee = this.calculateTransactionFee(maxEstimatedSize, feeRate);
        targetAmount = totalOutputAmount + maxEstimatedFee;

        if (totalAvailable < targetAmount) {
          throw new BSVError(
            `Insufficient funds for transaction and fee. Available: ${totalAvailable} sats, Required: ${targetAmount} sats (outputs: ${totalOutputAmount}, fee: ${maxEstimatedFee})`,
            'INSUFFICIENT_FUNDS'
          );
        }
        
        estimatedFee = maxEstimatedFee;
      }

      // Select UTXOs - use as many as needed to cover target amount
      const selectedUTXOs = this.selectUTXOs(utxos, targetAmount);
      const totalInputAmount = selectedUTXOs.reduce((sum, utxo) => sum + utxo.value, 0);

      // Recalculate fee with actual selected UTXOs for more accurate estimation
      const actualEstimatedSize = this.estimateTransactionSize(selectedUTXOs.length, outputs.length + 1);
      const actualEstimatedFee = this.calculateTransactionFee(actualEstimatedSize, feeRate);
      estimatedSize = actualEstimatedSize;

      // Final validation with actual fee (only if sender pays fee)
      if (!delegatorWalletId) {
        if (totalInputAmount < totalOutputAmount + actualEstimatedFee) {
          // Need more UTXOs, select again with updated target
          const updatedSelectedUTXOs = this.selectUTXOs(utxos, totalOutputAmount + actualEstimatedFee);
          const updatedTotalInput = updatedSelectedUTXOs.reduce((sum, utxo) => sum + utxo.value, 0);
          
          if (updatedTotalInput < totalOutputAmount + actualEstimatedFee) {
            throw new BSVError(
              `Insufficient funds after fee recalculation. Available: ${updatedTotalInput} sats, Required: ${totalOutputAmount + actualEstimatedFee} sats`,
              'INSUFFICIENT_FUNDS'
            );
          }
          
          // Use updated selection
          selectedUTXOs.length = 0;
          selectedUTXOs.push(...updatedSelectedUTXOs);
        }
        
        // Use the actual estimated fee
        estimatedFee = actualEstimatedFee;
      }

      // Create fee delegation request
      const requestId = uuidv4();
      const feeDelegationRequest = {
        id: requestId,
        userId,
        walletId,
        delegatorWalletId: delegatorWalletId || null,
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
      await redisUtils.set(`fee_delegation:${requestId}`, feeDelegationRequest); // 30 minutes
      await redisUtils.sadd(`user:${userId}:fee_requests`, requestId);

      logger.logTransaction(requestId, 'fee_delegation_request_created', {
        userId,
        walletId,
        delegatorWalletId: delegatorWalletId || null,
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
        await redisUtils.set(`fee_delegation:${requestId}`, request);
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

      await redisUtils.set(`fee_delegation:${requestId}`, request); // Keep for 1 hour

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
          await redisUtils.set(`fee_delegation:${requestId}`, request);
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
      // If a delegator wallet is used, the sender's change should not subtract the fee
      const change = request.delegatorWalletId ? (totalInput - totalOutput) : (totalInput - totalOutput - fee);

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
      // If a delegator wallet is specified, use its UTXOs to fund the fee
      if (request.delegatorWalletId) {
        // Get delegator wallet UTXOs from our wallet service (includes privateKey)
        const delegatorUTXOs = await walletService.getWalletUTXOs(request.delegatorWalletId);
        if (!delegatorUTXOs || delegatorUTXOs.length === 0) {
          throw new BSVError('Fee delegator wallet has no UTXOs available');
        }

        const feeUTXO = delegatorUTXOs.find(utxo => utxo.value >= request.estimatedFee + 16);
        if (!feeUTXO) {
          throw new BSVError('Fee delegator has insufficient funds');
        }

        // Add fee payment input from delegator
        transaction.from({
          txId: feeUTXO.tx_hash,
          outputIndex: feeUTXO.tx_pos,
          address: feeUTXO.address,
          script: bsv.Script.buildPublicKeyHashOut(feeUTXO.address).toHex(),
          satoshis: feeUTXO.value
        });

        // Add change back to delegator wallet if needed
        const delegatorChange = feeUTXO.value - request.estimatedFee;
        if (delegatorChange > 16) {
          const changeAddress = await walletService.generateNewAddress(request.delegatorWalletId, true);
          transaction.to(changeAddress.address, delegatorChange);
        }

        // Set transaction fee
        transaction.fee(request.estimatedFee);

        // Sign the fee input with delegator's private key for that address
        if (!feeUTXO.privateKey) {
          throw new BSVError('Missing delegator private key for selected UTXO');
        }
        const delegatorKey = new bsv.PrivateKey(feeUTXO.privateKey, this.network);
        transaction.sign(delegatorKey);

        return transaction;
      }

      // Fallback: use configured delegator private key/address
      if (!this.delegatorPrivateKey) {
        throw new BSVError('Fee delegator private key not configured');
      }

      const delegatorKey = new bsv.PrivateKey(this.delegatorPrivateKey, this.network);
      const delegatorAddress = delegatorKey.toAddress(this.network);

      // Get delegator UTXOs
      const chainUTXOs = await whatsOnChainService.getAddressUTXOs(delegatorAddress.toString());
      if (!chainUTXOs || chainUTXOs.length === 0) {
        throw new BSVError('Fee delegator has no UTXOs available');
      }
      const feeUTXO = chainUTXOs.find(utxo => utxo.value >= request.estimatedFee + 16);
      if (!feeUTXO) {
        throw new BSVError('Fee delegator has insufficient funds');
      }

      transaction.from({
        txId: feeUTXO.tx_hash,
        outputIndex: feeUTXO.tx_pos,
        address: delegatorAddress.toString(),
        script: bsv.Script.buildPublicKeyHashOut(delegatorAddress).toHex(),
        satoshis: feeUTXO.value
      });

      const delegatorChange = feeUTXO.value - request.estimatedFee;
      if (delegatorChange > 16) {
        transaction.to(delegatorAddress, delegatorChange);
      }

      transaction.fee(request.estimatedFee);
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

      await redisUtils.set(`fee_delegation:${requestId}`, request);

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
