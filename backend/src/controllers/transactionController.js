const asyncHandler = require('express-async-handler');
const transactionService = require('../services/transactionService');
const logger = require('../utils/logger');

class TransactionController {
  // Get all transactions for the authenticated user
  getUserTransactions = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { 
      limit = 50, 
      offset = 0, 
      sortBy = 'time', 
      sortOrder = 'desc',
      search 
    } = req.query;

    let result;

    if (search) {
      // Use search functionality if search term provided
      result = await transactionService.searchTransactions(userId, search, {
        limit: parseInt(limit),
        offset: parseInt(offset)
      });
    } else {
      // Get all user transactions
      result = await transactionService.getUserTransactions(userId, {
        limit: parseInt(limit),
        offset: parseInt(offset),
        sortBy,
        sortOrder
      });
    }

    logger.info('Retrieved user transactions', { 
      userId, 
      count: result.transactions.length,
      total: result.total,
      search: search || null
    });

    res.json({
      success: true,
      data: result
    });
  });

  // Search transactions
  searchTransactions = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { search, limit = 50, offset = 0 } = req.query;

    if (!search) {
      return res.status(400).json({
        success: false,
        error: 'Search term is required'
      });
    }

    const result = await transactionService.searchTransactions(userId, search, {
      limit: parseInt(limit),
      offset: parseInt(offset)
    });

    logger.info('Searched transactions', { 
      userId, 
      searchTerm: search,
      count: result.transactions.length,
      total: result.total
    });

    res.json({
      success: true,
      data: result
    });
  });

  // Get transaction statistics
  getTransactionStats = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { timeframe = '30d' } = req.query;

    const stats = await transactionService.getTransactionStats(userId, {
      timeframe
    });

    logger.info('Retrieved transaction stats', { 
      userId, 
      timeframe,
      total: stats.total,
      recent: stats.recent
    });

    res.json({
      success: true,
      data: stats
    });
  });

  // Get a specific transaction
  getTransaction = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { txid } = req.params;

    const transaction = await transactionService.getTransaction(txid, userId);

    if (!transaction) {
      return res.status(404).json({
        success: false,
        error: 'Transaction not found'
      });
    }

    logger.info('Retrieved transaction', { 
      userId, 
      txid,
      confirmations: transaction.confirmations
    });

    res.json({
      success: true,
      data: transaction
    });
  });
}

module.exports = new TransactionController();
