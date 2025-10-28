const feeDelegationService = require('../services/feeDelegationService');
const { asyncHandler } = require('../middleware/errorHandler');
const { socketHandler } = require('../websocket/socketHandler');
const logger = require('../utils/logger');

class FeeDelegationController {
  // Create fee delegation request
  createRequest = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const transactionData = req.body;

    const request = await feeDelegationService.createFeeDelegationRequest(userId, transactionData);

    // Broadcast to user
    socketHandler.broadcastToUser(userId, 'fee_delegation:request_created', {
      requestId: request.id,
      status: request.status,
      estimatedFee: request.estimatedFee
    });

    res.status(201).json({
      success: true,
      message: 'Fee delegation request created successfully',
      data: { request }
    });
  });

  // Process fee delegation request
  processRequest = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { requestId } = req.params;
    const { userSignedTx } = req.body;

    // Verify request ownership
    await feeDelegationService.getFeeDelegationRequest(requestId, userId);

    // Broadcast processing status
    socketHandler.broadcastFeeDelegationUpdate(requestId, {
      status: 'processing',
      message: 'Processing fee delegation request'
    });

    const result = await feeDelegationService.processFeeDelegationRequest(requestId, userSignedTx);

    // Broadcast completion
    socketHandler.broadcastFeeDelegationUpdate(requestId, {
      status: result.status,
      txid: result.txid,
      fee: result.fee,
      message: 'Fee delegation completed successfully'
    });

    res.json({
      success: true,
      message: 'Fee delegation processed successfully',
      data: result
    });
  });

  // Get fee delegation request
  getRequest = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { requestId } = req.params;

    const request = await feeDelegationService.getFeeDelegationRequest(requestId, userId);

    res.json({
      success: true,
      data: { request }
    });
  });

  // Get user's fee delegation requests
  getRequests = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { limit = 50, offset = 0 } = req.query;

    const result = await feeDelegationService.getUserFeeDelegationRequests(
      userId,
      parseInt(limit),
      parseInt(offset)
    );

    res.json({
      success: true,
      data: result
    });
  });

  // Cancel fee delegation request
  cancelRequest = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { requestId } = req.params;

    const result = await feeDelegationService.cancelFeeDelegationRequest(requestId, userId);

    // Broadcast cancellation
    socketHandler.broadcastFeeDelegationUpdate(requestId, {
      status: 'cancelled',
      message: 'Fee delegation request cancelled'
    });

    res.json({
      success: true,
      message: result.message
    });
  });

  // Get fee estimation
  getFeeEstimation = asyncHandler(async (req, res) => {
    const { inputCount, outputCount, feeRate } = req.query;

    if (!inputCount || !outputCount) {
      return res.status(400).json({
        success: false,
        error: 'inputCount and outputCount are required'
      });
    }

    const estimation = await feeDelegationService.getFeeEstimation(
      parseInt(inputCount),
      parseInt(outputCount),
      feeRate ? parseFloat(feeRate) : null
    );

    res.json({
      success: true,
      data: { estimation }
    });
  });

  // Get delegator status
  getDelegatorStatus = asyncHandler(async (req, res) => {
    const status = await feeDelegationService.getDelegatorStatus();

    res.json({
      success: true,
      data: { status }
    });
  });

  // Get fee delegation statistics (admin only)
  getStats = asyncHandler(async (req, res) => {
    // This would require admin role check
    const stats = {
      totalRequests: 0,
      completedRequests: 0,
      failedRequests: 0,
      totalFeesCollected: 0,
      averageFee: 0
    };

    res.json({
      success: true,
      data: { stats }
    });
  });
}

module.exports = new FeeDelegationController();
