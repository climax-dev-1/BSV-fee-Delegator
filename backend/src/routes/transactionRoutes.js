const express = require('express');
const router = express.Router();
const transactionController = require('../controllers/transactionController');
const { authenticateToken } = require('../middleware/auth');
const { validate } = require('../middleware/validation');
const { query, param } = require('express-validator');

// Validation middleware
const paginationValidation = [
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
  query('offset').optional().isInt({ min: 0 }).withMessage('Offset must be non-negative'),
];

const sortValidation = [
  query('sortBy').optional().isIn(['time', 'amount', 'confirmations']).withMessage('Invalid sort field'),
  query('sortOrder').optional().isIn(['asc', 'desc']).withMessage('Sort order must be asc or desc'),
];

const searchValidation = [
  query('search').optional().isLength({ min: 1, max: 100 }).withMessage('Search term must be 1-100 characters'),
];

const txidValidation = [
  param('txid').isLength({ min: 64, max: 64 }).withMessage('Transaction ID must be 64 characters'),
];

/**
 * @swagger
 * components:
 *   schemas:
 *     Transaction:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           description: Transaction ID
 *         txid:
 *           type: string
 *           description: Transaction hash
 *         type:
 *           type: string
 *           enum: [incoming, outgoing]
 *           description: Transaction type
 *         amount:
 *           type: number
 *           description: Transaction amount in satoshis
 *         confirmations:
 *           type: number
 *           description: Number of confirmations
 *         timestamp:
 *           type: string
 *           format: date-time
 *           description: Transaction timestamp
 *         walletId:
 *           type: string
 *           description: Associated wallet ID
 *         walletName:
 *           type: string
 *           description: Associated wallet name
 *         address:
 *           type: string
 *           description: Associated address
 *         fee:
 *           type: number
 *           description: Transaction fee in satoshis
 *         status:
 *           type: string
 *           enum: [confirmed, pending]
 *           description: Transaction status
 *     TransactionList:
 *       type: object
 *       properties:
 *         transactions:
 *           type: array
 *           items:
 *             $ref: '#/components/schemas/Transaction'
 *         total:
 *           type: number
 *           description: Total number of transactions
 *         limit:
 *           type: number
 *           description: Number of transactions per page
 *         offset:
 *           type: number
 *           description: Number of transactions skipped
 */

/**
 * @swagger
 * /api/transactions/user:
 *   get:
 *     summary: Get all transactions for the authenticated user
 *     tags: [Transactions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 50
 *         description: Number of transactions to return
 *       - in: query
 *         name: offset
 *         schema:
 *           type: integer
 *           minimum: 0
 *           default: 0
 *         description: Number of transactions to skip
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [time, amount, confirmations]
 *           default: time
 *         description: Field to sort by
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: desc
 *         description: Sort order
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search term for filtering transactions
 *     responses:
 *       200:
 *         description: Transactions retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   $ref: '#/components/schemas/TransactionList'
 */
router.get('/user', authenticateToken, transactionController.getUserTransactions);

/**
 * @swagger
 * /api/transactions/search:
 *   get:
 *     summary: Search transactions
 *     tags: [Transactions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: search
 *         required: true
 *         schema:
 *           type: string
 *         description: Search term
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 50
 *         description: Number of transactions to return
 *       - in: query
 *         name: offset
 *         schema:
 *           type: integer
 *           minimum: 0
 *           default: 0
 *         description: Number of transactions to skip
 *     responses:
 *       200:
 *         description: Search results retrieved successfully
 */
router.get('/search', authenticateToken, paginationValidation, searchValidation, validate, transactionController.searchTransactions);

/**
 * @swagger
 * /api/transactions/stats:
 *   get:
 *     summary: Get transaction statistics for the authenticated user
 *     tags: [Transactions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: timeframe
 *         schema:
 *           type: string
 *           enum: [7d, 30d, 90d]
 *           default: 30d
 *         description: Time period for statistics
 *     responses:
 *       200:
 *         description: Statistics retrieved successfully
 */
router.get('/stats', authenticateToken, validate, transactionController.getTransactionStats);

/**
 * @swagger
 * /api/transactions/{txid}:
 *   get:
 *     summary: Get a specific transaction by ID
 *     tags: [Transactions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: txid
 *         required: true
 *         schema:
 *           type: string
 *         description: Transaction ID
 *     responses:
 *       200:
 *         description: Transaction retrieved successfully
 *       404:
 *         description: Transaction not found
 */
router.get('/:txid', authenticateToken, txidValidation, validate, transactionController.getTransaction);

module.exports = router;
