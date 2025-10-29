const express = require('express');
const { body, param, query } = require('express-validator');
const feeDelegationController = require('../controllers/feeDelegationController');
const { authenticateToken, validateSession } = require('../middleware/auth');
const { validate } = require('../middleware/validation');

const router = express.Router();

// Apply authentication to all fee delegation routes
router.use(authenticateToken, validateSession);

// Validation rules
const createRequestValidation = [
  body('walletId').isUUID().withMessage('Valid wallet ID is required'),
  body('delegatorWalletId').optional().isUUID().withMessage('Delegator wallet ID must be valid UUID'),
  body('outputs').isArray({ min: 1 }).withMessage('At least one output is required'),
  body('outputs.*.address').notEmpty().withMessage('Output address is required'),
  body('outputs.*.amount').isInt({ min: 1 }).withMessage('Output amount must be positive'),
  body('feeRate').optional().isFloat({ min: 0.1 }).withMessage('Fee rate must be positive'),
  body('metadata').optional().isObject().withMessage('Metadata must be an object')
];

const processRequestValidation = [
  body('userSignedTx').optional().isString().withMessage('User signed transaction must be a string')
];

const requestIdValidation = [
  param('requestId').isUUID().withMessage('Invalid request ID format')
];

const paginationValidation = [
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
  query('offset').optional().isInt({ min: 0 }).withMessage('Offset must be non-negative')
];

const feeEstimationValidation = [
  query('inputCount').isInt({ min: 1 }).withMessage('Input count must be positive'),
  query('outputCount').isInt({ min: 1 }).withMessage('Output count must be positive'),
  query('feeRate').optional().isFloat({ min: 0.1 }).withMessage('Fee rate must be positive')
];

/**
 * @swagger
 * components:
 *   schemas:
 *     FeeDelegationRequest:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           description: Request ID
 *         userId:
 *           type: string
 *           description: User ID
 *         walletId:
 *           type: string
 *           description: Wallet ID
 *         status:
 *           type: string
 *           enum: [pending, processing, completed, failed, cancelled, expired]
 *         outputs:
 *           type: array
 *           items:
 *             type: object
 *             properties:
 *               address:
 *                 type: string
 *               amount:
 *                 type: number
 *         totalOutputAmount:
 *           type: number
 *           description: Total output amount in satoshis
 *         estimatedFee:
 *           type: number
 *           description: Estimated fee in satoshis
 *         txid:
 *           type: string
 *           description: Transaction ID (when completed)
 *         createdAt:
 *           type: string
 *           format: date-time
 *         expiresAt:
 *           type: string
 *           format: date-time
 */

/**
 * @swagger
 * /api/fee-delegation/requests:
 *   post:
 *     summary: Create fee delegation request
 *     tags: [Fee Delegation]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - walletId
 *               - outputs
 *             properties:
 *               walletId:
 *                 type: string
 *                 format: uuid
 *                 description: Wallet ID to use for transaction
 *               outputs:
 *                 type: array
 *                 minItems: 1
 *                 items:
 *                   type: object
 *                   required:
 *                     - address
 *                     - amount
 *                   properties:
 *                     address:
 *                       type: string
 *                       description: Recipient address
 *                     amount:
 *                       type: number
 *                       minimum: 1
 *                       description: Amount in satoshis
 *               feeRate:
 *                 type: number
 *                 minimum: 0.1
 *                 description: Custom fee rate (satoshis per byte)
 *               metadata:
 *                 type: object
 *                 description: Additional metadata
 *     responses:
 *       201:
 *         description: Fee delegation request created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 data:
 *                   type: object
 *                   properties:
 *                     request:
 *                       $ref: '#/components/schemas/FeeDelegationRequest'
 */
router.post('/requests', createRequestValidation, validate, feeDelegationController.createRequest);

/**
 * @swagger
 * /api/fee-delegation/requests/{requestId}/process:
 *   post:
 *     summary: Process fee delegation request
 *     tags: [Fee Delegation]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: requestId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               userSignedTx:
 *                 type: string
 *                 description: User-signed transaction hex (optional)
 *     responses:
 *       200:
 *         description: Fee delegation processed successfully
 */
router.post('/requests/:requestId/process', requestIdValidation, processRequestValidation, validate, feeDelegationController.processRequest);

/**
 * @swagger
 * /api/fee-delegation/requests:
 *   get:
 *     summary: Get user's fee delegation requests
 *     tags: [Fee Delegation]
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
 *       - in: query
 *         name: offset
 *         schema:
 *           type: integer
 *           minimum: 0
 *           default: 0
 *     responses:
 *       200:
 *         description: Requests retrieved successfully
 */
router.get('/requests', paginationValidation, validate, feeDelegationController.getRequests);

/**
 * @swagger
 * /api/fee-delegation/requests/{requestId}:
 *   get:
 *     summary: Get specific fee delegation request
 *     tags: [Fee Delegation]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: requestId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Request retrieved successfully
 */
router.get('/requests/:requestId', requestIdValidation, validate, feeDelegationController.getRequest);

/**
 * @swagger
 * /api/fee-delegation/requests/{requestId}/cancel:
 *   post:
 *     summary: Cancel fee delegation request
 *     tags: [Fee Delegation]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: requestId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Request cancelled successfully
 */
router.post('/requests/:requestId/cancel', requestIdValidation, validate, feeDelegationController.cancelRequest);

/**
 * @swagger
 * /api/fee-delegation/fee-estimation:
 *   get:
 *     summary: Get fee estimation
 *     tags: [Fee Delegation]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: inputCount
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *       - in: query
 *         name: outputCount
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *       - in: query
 *         name: feeRate
 *         schema:
 *           type: number
 *           minimum: 0.1
 *     responses:
 *       200:
 *         description: Fee estimation retrieved successfully
 */
router.get('/fee-estimation', feeEstimationValidation, validate, feeDelegationController.getFeeEstimation);

/**
 * @swagger
 * /api/fee-delegation/delegator/status:
 *   get:
 *     summary: Get fee delegator status
 *     tags: [Fee Delegation]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Delegator status retrieved successfully
 */
router.get('/delegator/status', feeDelegationController.getDelegatorStatus);

/**
 * @swagger
 * /api/fee-delegation/stats:
 *   get:
 *     summary: Get fee delegation statistics
 *     tags: [Fee Delegation]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Statistics retrieved successfully
 */
router.get('/stats', feeDelegationController.getStats);

module.exports = router;
