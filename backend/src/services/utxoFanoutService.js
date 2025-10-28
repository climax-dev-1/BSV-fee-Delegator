const bsv = require('bsv');
const { v4: uuidv4 } = require('uuid');
const { utils: redisUtils } = require('../config/redis');
const logger = require('../utils/logger');
const walletService = require('./walletService');
const whatsOnChainService = require('./whatsOnChainService');
const utxoPoolService = require('./utxoPoolService');
const { 
  ValidationError, 
  BSVError, 
  NotFoundError 
} = require('../middleware/errorHandler');

class UTXOFanoutService {
  constructor() {
    this.network = process.env.BSV_NETWORK === 'testnet' ? bsv.Networks.testnet : bsv.Networks.mainnet;
    this.feeRate = parseFloat(process.env.BSV_FEE_RATE) || 0.05;
    this.dustLimit = 16; // minimum UTXO value in satoshis
    this.maxOutputsPerTx = 1000; // maximum outputs per transaction
    this.minFanoutAmount = 0; // no minimum total amount for fanout
  }

  // Create UTXO fanout request
  async createFanoutRequest(userId, fanoutData) {
    try {
      const {
        walletId,
        sourceUTXOs = [], // specific UTXOs to use, or empty for auto-selection
        fanoutPattern,
        fanoutType = 'new-addresses', // 'new-addresses' or 'original-address'
        useFeeDelegate = false, // Default: do NOT use fee delegation
        totalAmount,
        outputCount,
        outputAmount,
        metadata = {}
      } = fanoutData;

      // Validate inputs
      if (!walletId) {
        throw new ValidationError('Wallet ID is required');
      }

      if (!fanoutPattern || !['equal', 'custom', 'random'].includes(fanoutPattern)) {
        throw new ValidationError('Invalid fanout pattern');
      }

      if (!fanoutType || !['new-addresses', 'original-address'].includes(fanoutType)) {
        throw new ValidationError('Invalid fanout type');
      }

      // Get user wallet
      const wallet = await walletService.getWallet(walletId, userId);
      if (!wallet) {
        throw new NotFoundError('Wallet not found');
      }

      // Get available UTXOs
      let availableUTXOs;
      if (sourceUTXOs.length > 0) {
        // Use specified UTXOs
        availableUTXOs = await this.validateSourceUTXOs(sourceUTXOs, walletId);
      } else {
        // Get all wallet UTXOs
        availableUTXOs = await walletService.getWalletUTXOs(walletId);
      }

      if (!availableUTXOs || availableUTXOs.length === 0) {
        throw new BSVError('No UTXOs available for fanout', 'NO_UTXOS');
      }

      // Generate fanout plan
      const fanoutPlan = await this.generateFanoutPlan({
        fanoutPattern,
        fanoutType,
        useFeeDelegate,
        totalAmount,
        outputCount,
        outputAmount,
        availableUTXOs,
        walletId
      });

      // Create fanout request
      const requestId = uuidv4();
      const fanoutRequest = {
        id: requestId,
        userId,
        walletId,
        status: 'pending',
        fanoutPattern,
        fanoutType,
        useFeeDelegate,
        fanoutPlan,
        totalInputAmount: fanoutPlan.totalInputAmount,
        totalOutputAmount: fanoutPlan.totalOutputAmount,
        totalFee: fanoutPlan.totalFee,
        transactionCount: fanoutPlan.transactions.length,
        metadata,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() // 1 hour
      };

      // Store the request
      // await redisUtils.setex(`fanout:${requestId}`, 3600, fanoutRequest); // 1 hour
      await redisUtils.set(`fanout:${requestId}`, fanoutRequest);
      await redisUtils.sadd(`user:${userId}:fanout_requests`, requestId);

      logger.logTransaction(requestId, 'fanout_request_created', {
        userId,
        walletId,
        pattern: fanoutPattern,
        outputCount: fanoutPlan.totalOutputCount,
        totalAmount: fanoutPlan.totalOutputAmount
      });

      return fanoutRequest;
    } catch (error) {
      logger.logError(error, { action: 'createFanoutRequest', userId });
      throw error;
    }
  }

  // Generate fanout plan
  async generateFanoutPlan(params) {
    try {
      const {
        fanoutPattern,
        fanoutType = 'new-addresses',
        useFeeDelegate = false,
        totalAmount,
        outputCount,
        outputAmount,
        availableUTXOs,
        walletId
      } = params;

      let outputs = [];

      // Generate outputs based on pattern
      switch (fanoutPattern) {
        case 'equal':
          outputs = await this.generateEqualFanout(outputCount, outputAmount || totalAmount / outputCount);
          break;
        case 'custom':
          outputs = await this.generateCustomFanout(params.customAmounts || []);
          break;
        case 'random':
          outputs = await this.generateRandomFanout(outputCount, totalAmount);
          break;
        default:
          throw new ValidationError('Invalid fanout pattern');
      }

      // Validate outputs
      this.validateOutputs(outputs);

      // Calculate total output amount
      const totalOutputAmount = outputs.reduce((sum, output) => sum + output.amount, 0);

      // Select UTXOs to cover the total amount
      const selectedUTXOs = this.selectUTXOsForAmount(availableUTXOs, totalOutputAmount);
      const totalInputAmount = selectedUTXOs.reduce((sum, utxo) => sum + utxo.value, 0);

      if (totalInputAmount < totalOutputAmount) {
        throw new BSVError('Insufficient funds for fanout', 'INSUFFICIENT_FUNDS');
      }

      // Split outputs into multiple transactions if needed
      const transactions = await this.splitIntoTransactions(
        selectedUTXOs,
        outputs,
        walletId,
        fanoutType,
        useFeeDelegate
      );

      // Calculate total fees
      const totalFee = useFeeDelegate ? 0 : transactions.reduce((sum, tx) => sum + tx.estimatedFee, 0);

      console.log("------------------------------");
      console.log("totalInputAmount", totalInputAmount);
      console.log("totalOutputAmount", totalOutputAmount);
      console.log("totalFee", totalFee);
      console.log("------------------------------");

      // Check if we have enough funds including fees
      if (!useFeeDelegate && totalInputAmount < totalOutputAmount + totalFee) {
        throw new BSVError('Insufficient funds for fanout including fees', 'INSUFFICIENT_FUNDS');
      }

      return {
        transactions,
        totalInputAmount,
        totalOutputAmount,
        totalFee,
        totalOutputCount: outputs.length,
        changeAmount: totalInputAmount - totalOutputAmount - (useFeeDelegate ? 0 : totalFee),
        useFeeDelegate
      };
    } catch (error) {
      logger.logError(error, { action: 'generateFanoutPlan' });
      throw error;
    }
  }

  // Generate equal amount fanout
  async generateEqualFanout(outputCount, outputAmount) {
    if (!outputCount || outputCount <= 0) {
      throw new ValidationError('Invalid output count');
    }

    if (!outputAmount || outputAmount < this.dustLimit) {
      throw new ValidationError(`Output amount must be at least ${this.dustLimit} satoshis`);
    }

    const outputs = [];
    for (let i = 0; i < outputCount; i++) {
      outputs.push({
        amount: Math.floor(outputAmount),
        index: i
      });
    }

    return outputs;
  }

  // Generate custom amount fanout
  async generateCustomFanout(customAmounts) {
    if (!Array.isArray(customAmounts) || customAmounts.length === 0) {
      throw new ValidationError('Custom amounts array is required');
    }

    const outputs = customAmounts.map((amount, index) => {
      if (amount < this.dustLimit) {
        throw new ValidationError(`Output ${index} amount must be at least ${this.dustLimit} satoshis`);
      }
      return {
        amount: Math.floor(amount),
        index
      };
    });

    return outputs;
  }

  // Generate random amount fanout
  async generateRandomFanout(outputCount, totalAmount) {
    if (!outputCount || outputCount <= 0) {
      throw new ValidationError('Invalid output count');
    }

    if (!totalAmount || totalAmount < outputCount * this.dustLimit) {
      throw new ValidationError('Total amount too small for requested output count');
    }

    const outputs = [];
    let remainingAmount = totalAmount;

    for (let i = 0; i < outputCount - 1; i++) {
      // Random amount between dust limit and remaining amount / remaining outputs
      const maxAmount = Math.floor((remainingAmount - (outputCount - i - 1) * this.dustLimit) / 2);
      const amount = Math.floor(Math.random() * (maxAmount - this.dustLimit) + this.dustLimit);
      
      outputs.push({
        amount,
        index: i
      });
      
      remainingAmount -= amount;
    }

    // Last output gets remaining amount
    outputs.push({
      amount: remainingAmount,
      index: outputCount - 1
    });

    return outputs;
  }

  // Validate outputs
  validateOutputs(outputs) {
    if (!Array.isArray(outputs) || outputs.length === 0) {
      throw new ValidationError('No outputs generated');
    }

    for (const output of outputs) {
      if (output.amount < this.dustLimit) {
        throw new ValidationError(`Output amount ${output.amount} is below dust limit ${this.dustLimit}`);
      }
    }
  }

  // Split outputs into multiple transactions
  async splitIntoTransactions(selectedUTXOs, outputs, walletId, fanoutType = 'new-addresses', useFeeDelegate = true) {
    const transactions = [];
    let currentOutputs = [];
    let currentInputs = [];
    let currentInputAmount = 0;
    let utxoIndex = 0;

    for (let i = 0; i < outputs.length; i++) {
      currentOutputs.push(outputs[i]);

      // Check if we need more inputs
      const currentOutputAmount = currentOutputs.reduce((sum, output) => sum + output.amount, 0);
      
      while (currentInputAmount < currentOutputAmount && utxoIndex < selectedUTXOs.length) {
        currentInputs.push(selectedUTXOs[utxoIndex]);
        currentInputAmount += selectedUTXOs[utxoIndex].value;
        utxoIndex++;
      }

      // Create transaction when we reach max outputs or end of outputs
      if (currentOutputs.length >= this.maxOutputsPerTx || i === outputs.length - 1) {
        // Generate addresses for outputs based on fanout type
        const outputsWithAddresses = fanoutType === 'original-address' 
          ? await this.generateOutputAddressesForOriginal(currentOutputs, selectedUTXOs)
          : await this.generateOutputAddresses(currentOutputs, walletId);

        // Estimate transaction fee
        const estimatedSize = this.estimateTransactionSize(currentInputs.length, outputsWithAddresses.length + 1); // +1 for change
        const estimatedFee = useFeeDelegate ? 0 : Math.ceil(estimatedSize * this.feeRate);

        // Calculate change (don't deduct fee if using fee delegation)
        const totalOutput = outputsWithAddresses.reduce((sum, output) => sum + output.amount, 0);
        const change = currentInputAmount - totalOutput - (useFeeDelegate ? 0 : estimatedFee);

        transactions.push({
          inputs: [...currentInputs],
          outputs: outputsWithAddresses,
          change: change > this.dustLimit ? change : 0,
          estimatedFee,
          estimatedSize
        });

        // Reset for next transaction
        currentOutputs = [];
        currentInputs = [];
        currentInputAmount = 0;
      }
    }

    return transactions;
  }

  // Generate addresses for outputs
  async generateOutputAddresses(outputs, walletId) {
    const outputsWithAddresses = [];

    for (const output of outputs) {
      // Generate new address for each output
      const addressData = await walletService.generateNewAddress(walletId, false);
      
      outputsWithAddresses.push({
        ...output,
        address: addressData.address,
        path: addressData.path
      });
    }

    return outputsWithAddresses;
  }

  // Generate addresses for outputs using original address (self-fanout)
  async generateOutputAddressesForOriginal(outputs, sourceUTXOs) {
    const outputsWithAddresses = [];
    
    // Use the first UTXO's address as the target address for all outputs
    if (!sourceUTXOs || sourceUTXOs.length === 0) {
      throw new ValidationError('No source UTXOs available for original address fanout');
    }
    
    const originalAddress = sourceUTXOs[0].address;
    
    for (const output of outputs) {
      outputsWithAddresses.push({
        ...output,
        address: originalAddress,
        path: null // No path needed for existing address
      });
    }

    return outputsWithAddresses;
  }

  // Execute fanout request
  async executeFanoutRequest(requestId, userId) {
    try {
      const request = await redisUtils.get(`fanout:${requestId}`);
      if (!request) {
        throw new NotFoundError('Fanout request not found or expired');
      }

      if (request.userId !== userId) {
        throw new ValidationError('Access denied');
      }

      if (request.status !== 'pending') {
        throw new ValidationError('Request already processed');
      }

      // Check if request has expired
      if (new Date() > new Date(request.expiresAt)) {
        request.status = 'expired';
        await redisUtils.setex(`fanout:${requestId}`, 3600, request);
        throw new ValidationError('Request has expired');
      }

      // Update status to processing
      request.status = 'processing';
      request.updatedAt = new Date().toISOString();
      await redisUtils.setex(`fanout:${requestId}`, 3600, request);

      const results = [];
      let successCount = 0;
      let failureCount = 0;

      // Execute each transaction
      for (let i = 0; i < request.fanoutPlan.transactions.length; i++) {
        const txPlan = request.fanoutPlan.transactions[i];
        
        try {
          const transaction = await this.buildFanoutTransaction(txPlan, request.walletId, request.useFeeDelegate);
          const txid = await this.broadcastTransaction(transaction, request.useFeeDelegate);

          results.push({
            transactionIndex: i,
            txid,
            status: 'success',
            outputCount: txPlan.outputs.length,
            fee: txPlan.estimatedFee
          });

          successCount++;

          logger.logTransaction(txid, 'fanout_transaction_success', {
            requestId,
            transactionIndex: i,
            outputCount: txPlan.outputs.length
          });

          // Remove spent UTXOs from pool
          for (const input of txPlan.inputs) {
            const utxoKey = `${input.tx_hash}:${input.tx_pos}`;
            try {
              await utxoPoolService.removeUTXOFromPool(utxoKey);
            } catch (poolError) {
              logger.logError(poolError, { 
                action: 'removeSpentUTXOFromPool', 
                utxoKey 
              });
            }
          }

          // Add new UTXOs to pool (outputs)
          const newUTXOs = txPlan.outputs.map((output, index) => ({
            tx_hash: txid,
            tx_pos: index,
            value: output.amount,
            address: output.address
          }));

          try {
            await utxoPoolService.addUTXOsToPool(newUTXOs, request.walletId, request.userId);
          } catch (poolError) {
            logger.logError(poolError, { 
              action: 'addFanoutUTXOsToPool', 
              txid,
              outputCount: newUTXOs.length 
            });
          }

        } catch (error) {
          results.push({
            transactionIndex: i,
            status: 'failed',
            error: error.message
          });

          failureCount++;

          logger.logError(error, {
            action: 'executeFanoutTransaction',
            requestId,
            transactionIndex: i
          });
        }
      }

      // Update final status
      request.status = failureCount === 0 ? 'completed' : 'partial';
      request.results = results;
      request.successCount = successCount;
      request.failureCount = failureCount;
      request.completedAt = new Date().toISOString();
      request.updatedAt = new Date().toISOString();

      await redisUtils.setex(`fanout:${requestId}`, 7200, request); // Keep for 2 hours

      logger.logTransaction(requestId, 'fanout_execution_completed', {
        userId,
        successCount,
        failureCount,
        totalTransactions: results.length
      });

      return {
        status: request.status,
        results,
        successCount,
        failureCount,
        totalTransactions: results.length
      };

    } catch (error) {
      // Update request status on error
      try {
        const request = await redisUtils.get(`fanout:${requestId}`);
        if (request) {
          request.status = 'failed';
          request.error = error.message;
          request.updatedAt = new Date().toISOString();
          await redisUtils.setex(`fanout:${requestId}`, 3600, request);
        }
      } catch (updateError) {
        logger.logError(updateError, { action: 'updateFailedFanoutRequest' });
      }

      logger.logError(error, { action: 'executeFanoutRequest', requestId, userId });
      throw error;
    }
  }

  // Build fanout transaction
  async buildFanoutTransaction(txPlan, walletId, useFeeDelegate = false) {
    try {
      const transaction = new bsv.Transaction();

      // Get wallet to access private keys (need raw wallet with encrypted data)
      const wallet = await redisUtils.get(`wallet:${walletId}`);
      if (!wallet) {
        throw new BSVError('Wallet not found');
      }

      // Add inputs with private keys for signing
      const privateKeys = [];
      for (const utxo of txPlan.inputs) {
        transaction.from({
          txId: utxo.tx_hash,
          outputIndex: utxo.tx_pos,
          address: utxo.address,
          script: bsv.Script.buildPublicKeyHashOut(utxo.address).toHex(),
          satoshis: utxo.value
        });

        // Get private key for this UTXO's address
        const addressMapping = await redisUtils.get(`address:${utxo.address}`);
        if (!addressMapping) {
          throw new BSVError(`Address mapping not found for ${utxo.address}`);
        }

        // Get HD wallet and derive private key for this address
        let hdWallet;
        if (wallet.type === 'HD_XPRV') {
          // Decrypt xprv
          const xprv = walletService.decryptData(wallet.encryptedXprv, wallet.userId);
          hdWallet = walletService.importHDWalletFromXprv(xprv);
        } else if (wallet.type === 'HD' || wallet.type === 'HD_MNEMONIC') {
          // Decrypt mnemonic
          const mnemonic = walletService.decryptData(wallet.encryptedMnemonic, wallet.userId);
          hdWallet = walletService.createHDWallet(mnemonic);
        } else {
          throw new BSVError('Unsupported wallet type for transaction signing');
        }

        // Derive address data with private key
        const addressData = walletService.deriveAddress(
          hdWallet.account,
          addressMapping.addressIndex,
          addressMapping.isChange
        );

        privateKeys.push(new bsv.PrivateKey(addressData.privateKey));
      }

      // Add outputs
      for (const output of txPlan.outputs) {
        transaction.to(output.address, output.amount);
      }

      console.log("===============================");
      console.log(txPlan.change);
      console.log("===============================");
      // Add change output if needed
      if (txPlan.change > 0) {
        const changeAddress = await walletService.generateNewAddress(walletId, true);
        transaction.to(changeAddress.address, txPlan.change);
      }

      // Set fee only if not using fee delegation
      if (!useFeeDelegate) {
        transaction.fee(txPlan.estimatedFee);
      }

      // Sign transaction with all private keys
      for (const privateKey of privateKeys) {
        transaction.sign(privateKey);
      }

      return transaction;
    } catch (error) {
      logger.logError(error, { action: 'buildFanoutTransaction' });
      throw new BSVError('Failed to build fanout transaction: ' + error.message);
    }
  }

  // Broadcast transaction
  async broadcastTransaction(transaction, useFeeDelegate = true) {
    try {
      const txHex = transaction.toString();
      const txid = await whatsOnChainService.broadcastTransaction(txHex);

      logger.logTransaction(txid, 'fanout_transaction_broadcast', {
        size: txHex.length / 2,
        fee: transaction.getFee(),
        outputCount: transaction.outputs.length
      });

      return txid;
    } catch (error) {
      logger.logError(error, { action: 'broadcastFanoutTransaction' });
      throw new BSVError('Failed to broadcast fanout transaction');
    }
  }

  // Validate source UTXOs
  async validateSourceUTXOs(sourceUTXOs, walletId) {
    const validatedUTXOs = [];

    for (const utxo of sourceUTXOs) {
      // Verify UTXO belongs to wallet
      const addressMapping = await redisUtils.get(`address:${utxo.address}`);
      if (!addressMapping || addressMapping.walletId !== walletId) {
        throw new ValidationError(`UTXO ${utxo.tx_hash}:${utxo.tx_pos} does not belong to wallet`);
      }

      // Verify UTXO exists and is unspent
      try {
        const utxoInfo = await whatsOnChainService.getTransaction(utxo.tx_hash);
        if (!utxoInfo || utxoInfo.vout.length <= utxo.tx_pos) {
          throw new ValidationError(`UTXO ${utxo.tx_hash}:${utxo.tx_pos} not found`);
        }

        validatedUTXOs.push({
          ...utxo,
          value: utxoInfo.vout[utxo.tx_pos].value * 100000000 // Convert to satoshis
        });
      } catch (error) {
        throw new ValidationError(`Failed to validate UTXO ${utxo.tx_hash}:${utxo.tx_pos}`);
      }
    }

    return validatedUTXOs;
  }

  // Select UTXOs for amount
  selectUTXOsForAmount(utxos, targetAmount) {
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

  // Estimate transaction size
  estimateTransactionSize(inputCount, outputCount) {
    const baseSize = 10;
    const inputSize = inputCount * 148;
    const outputSize = outputCount * 34;
    
    return baseSize + inputSize + outputSize;
  }

  // Get fanout request
  async getFanoutRequest(requestId, userId) {
    try {
      const request = await redisUtils.get(`fanout:${requestId}`);
      if (!request) {
        throw new NotFoundError('Fanout request not found');
      }

      if (request.userId !== userId) {
        throw new ValidationError('Access denied');
      }

      return request;
    } catch (error) {
      logger.logError(error, { action: 'getFanoutRequest', requestId, userId });
      throw error;
    }
  }

  // Get user's fanout requests
  async getUserFanoutRequests(userId, limit = 50, offset = 0) {
    try {
      const requestIds = await redisUtils.smembers(`user:${userId}:fanout_requests`);
      const requests = [];

      for (const requestId of requestIds.slice(offset, offset + limit)) {
        try {
          const request = await redisUtils.get(`fanout:${requestId}`);
          if (request) {
            // Remove detailed plan data for list view
            const { fanoutPlan, ...publicRequest } = request;
            publicRequest.outputCount = fanoutPlan?.totalOutputCount || 0;
            requests.push(publicRequest);
          }
        } catch (error) {
          logger.logError(error, { action: 'getUserFanoutRequests', requestId });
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
      logger.logError(error, { action: 'getUserFanoutRequests', userId });
      throw error;
    }
  }

  // Generate fanout preview without storing request
  async generateFanoutPreview(userId, fanoutData) {
    try {
      const {
        walletId,
        sourceUTXOs = [],
        fanoutPattern,
        fanoutType = 'new-addresses',
        useFeeDelegate = true,
        totalAmount,
        outputCount,
        outputAmount,
        customAmounts
      } = fanoutData;

      // Validate inputs
      if (!walletId) {
        throw new ValidationError('Wallet ID is required');
      }

      if (!fanoutPattern || !['equal', 'custom', 'random'].includes(fanoutPattern)) {
        throw new ValidationError('Invalid fanout pattern');
      }

      if (!fanoutType || !['new-addresses', 'original-address'].includes(fanoutType)) {
        throw new ValidationError('Invalid fanout type');
      }

      // Get user wallet
      const wallet = await walletService.getWallet(walletId, userId);
      if (!wallet) {
        throw new NotFoundError('Wallet not found');
      }

      // Get available UTXOs
      let availableUTXOs;
      if (sourceUTXOs.length > 0) {
        availableUTXOs = await this.validateSourceUTXOs(sourceUTXOs, walletId);
      } else {
        availableUTXOs = await walletService.getWalletUTXOs(walletId);
      }

      if (!availableUTXOs || availableUTXOs.length === 0) {
        throw new BSVError('No UTXOs available for fanout', 'NO_UTXOS');
      }

      // Generate fanout plan
      const fanoutPlan = await this.generateFanoutPlan({
        fanoutPattern,
        fanoutType,
        useFeeDelegate,
        totalAmount,
        outputCount,
        outputAmount,
        customAmounts,
        availableUTXOs,
        walletId
      });

      return {
        plan: fanoutPlan,
        totalInputAmount: fanoutPlan.totalInputAmount,
        totalOutputAmount: fanoutPlan.totalOutputAmount,
        totalFee: fanoutPlan.totalFee,
        transactionCount: fanoutPlan.transactions.length
      };
    } catch (error) {
      logger.logError(error, { action: 'generateFanoutPreview', userId });
      throw error;
    }
  }

  // Cancel fanout request
  async cancelFanoutRequest(requestId, userId) {
    try {
      const request = await redisUtils.get(`fanout:${requestId}`);
      if (!request) {
        throw new NotFoundError('Fanout request not found');
      }

      if (request.userId !== userId) {
        throw new ValidationError('Access denied');
      }

      if (!['pending', 'processing'].includes(request.status)) {
        throw new ValidationError('Cannot cancel completed or failed request');
      }

      // Update request status
      request.status = 'cancelled';
      request.cancelledAt = new Date().toISOString();
      request.updatedAt = new Date().toISOString();

      await redisUtils.setex(`fanout:${requestId}`, 3600, request);

      logger.logTransaction(requestId, 'fanout_request_cancelled', { userId });

      return { message: 'Fanout request cancelled successfully' };
    } catch (error) {
      logger.logError(error, { action: 'cancelFanoutRequest', requestId, userId });
      throw error;
    }
  }
}

module.exports = new UTXOFanoutService();
