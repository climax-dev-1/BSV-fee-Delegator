const utxoFanoutService = require('../services/utxoFanoutService');
const { asyncHandler } = require('../middleware/errorHandler');
const { socketHandler } = require('../websocket/socketHandler');
const logger = require('../utils/logger');

class UTXOFanoutController {
  // Create fanout request
  createFanoutRequest = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const fanoutData = req.body;

    const request = await utxoFanoutService.createFanoutRequest(userId, fanoutData);

    // Broadcast to user
    socketHandler.broadcastToUser(userId, 'fanout:request_created', {
      requestId: request.id,
      status: request.status,
      outputCount: request.fanoutPlan.totalOutputCount,
      totalAmount: request.totalOutputAmount
    });

    res.status(201).json({
      success: true,
      message: 'UTXO fanout request created successfully',
      data: { request }
    });
  });

  // Execute fanout request
  executeFanoutRequest = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { requestId } = req.params;

    // Verify request ownership
    await utxoFanoutService.getFanoutRequest(requestId, userId);

    // Broadcast processing status
    socketHandler.broadcastFanoutUpdate(requestId, {
      status: 'processing',
      message: 'Executing UTXO fanout request'
    });

    const result = await utxoFanoutService.executeFanoutRequest(requestId, userId);

    // Broadcast completion
    socketHandler.broadcastFanoutUpdate(requestId, {
      status: result.status,
      successCount: result.successCount,
      failureCount: result.failureCount,
      totalTransactions: result.totalTransactions,
      message: 'UTXO fanout execution completed'
    });

    res.json({
      success: true,
      message: 'UTXO fanout executed successfully',
      data: result
    });
  });

  // Get fanout request
  getFanoutRequest = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { requestId } = req.params;

    const request = await utxoFanoutService.getFanoutRequest(requestId, userId);

    res.json({
      success: true,
      data: { request }
    });
  });

  // Get user's fanout requests
  getFanoutRequests = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { limit = 50, offset = 0 } = req.query;

    const result = await utxoFanoutService.getUserFanoutRequests(
      userId,
      parseInt(limit),
      parseInt(offset)
    );

    res.json({
      success: true,
      data: result
    });
  });

  // Cancel fanout request
  cancelFanoutRequest = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { requestId } = req.params;

    const result = await utxoFanoutService.cancelFanoutRequest(requestId, userId);

    // Broadcast cancellation
    socketHandler.broadcastFanoutUpdate(requestId, {
      status: 'cancelled',
      message: 'UTXO fanout request cancelled'
    });

    res.json({
      success: true,
      message: result.message
    });
  });

  // Preview fanout plan
  previewFanout = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const fanoutData = req.body;

    // Generate preview plan without creating a stored request
    const previewPlan = await utxoFanoutService.generateFanoutPreview(userId, fanoutData);

    res.json({
      success: true,
      message: 'Fanout plan generated successfully',
      data: previewPlan
    });
  });

  // Get fanout statistics
  getFanoutStats = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { walletId } = req.query;

    // This would calculate statistics for user's fanout operations
    const stats = {
      totalFanoutRequests: 0,
      completedFanouts: 0,
      totalUTXOsCreated: 0,
      totalAmountFannedOut: 0,
      averageOutputsPerFanout: 0,
      totalFeesPaid: 0
    };

    res.json({
      success: true,
      data: { stats }
    });
  });

  // Get fanout patterns
  getFanoutPatterns = asyncHandler(async (req, res) => {
    const patterns = [
      {
        id: 'equal',
        name: 'Equal Distribution',
        description: 'Distribute amount equally across all outputs',
        parameters: ['outputCount', 'outputAmount']
      },
      {
        id: 'custom',
        name: 'Custom Amounts',
        description: 'Specify custom amount for each output',
        parameters: ['customAmounts']
      },
      {
        id: 'random',
        name: 'Random Distribution',
        description: 'Randomly distribute total amount across outputs',
        parameters: ['outputCount', 'totalAmount']
      }
    ];

    res.json({
      success: true,
      data: { patterns }
    });
  });

  // Validate fanout parameters
  validateFanout = asyncHandler(async (req, res) => {
    const { fanoutPattern, outputCount, totalAmount, outputAmount, customAmounts } = req.body;

    const validation = {
      valid: true,
      errors: [],
      warnings: []
    };

    // Basic validation
    if (!fanoutPattern) {
      validation.valid = false;
      validation.errors.push('Fanout pattern is required');
    }

    if (fanoutPattern === 'equal') {
      if (!outputCount || outputCount <= 0) {
        validation.valid = false;
        validation.errors.push('Output count must be greater than 0');
      }
      if (!outputAmount || outputAmount < 546) {
        validation.valid = false;
        validation.errors.push('Output amount must be at least 546 satoshis');
      }
    }

    if (fanoutPattern === 'custom') {
      if (!customAmounts || !Array.isArray(customAmounts) || customAmounts.length === 0) {
        validation.valid = false;
        validation.errors.push('Custom amounts array is required');
      } else {
        for (let i = 0; i < customAmounts.length; i++) {
          if (customAmounts[i] < 546) {
            validation.valid = false;
            validation.errors.push(`Output ${i + 1} amount must be at least 546 satoshis`);
          }
        }
      }
    }

    if (fanoutPattern === 'random') {
      if (!outputCount || outputCount <= 0) {
        validation.valid = false;
        validation.errors.push('Output count must be greater than 0');
      }
      if (!totalAmount || totalAmount < outputCount * 546) {
        validation.valid = false;
        validation.errors.push('Total amount too small for requested output count');
      }
    }

    // Add warnings
    if (outputCount > 1000) {
      validation.warnings.push('Large output count may result in multiple transactions');
    }

    res.json({
      success: true,
      data: { validation }
    });
  });
}

module.exports = new UTXOFanoutController();
