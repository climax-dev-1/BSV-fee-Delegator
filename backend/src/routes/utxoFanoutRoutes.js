const express = require('express');
const { body, param, query } = require('express-validator');
const utxoFanoutController = require('../controllers/utxoFanoutController');
const { authenticateToken, validateSession } = require('../middleware/auth');
const { validate } = require('../middleware/validation');

const router = express.Router();

// Apply authentication to all UTXO fanout routes
router.use(authenticateToken, validateSession);

// Validation rules
const createFanoutRequestValidation = [
  body('walletId').isUUID().withMessage('Valid wallet ID is required'),
  body('fanoutPattern').isIn(['equal', 'custom', 'random']).withMessage('Invalid fanout pattern'),
  body('fanoutType').optional().isIn(['new-addresses', 'original-address']).withMessage('Invalid fanout type'),
  body('outputCount').optional().isInt({ min: 1, max: 10000 }).withMessage('Output count must be between 1 and 10000'),
  body('totalAmount').optional().isInt({ min: 1000 }).withMessage('Total amount must be at least 1000 satoshis'),
  body('outputAmount').optional().isInt({ min: 16 }).withMessage('Output amount must be at least 16 satoshis'),
  body('customAmounts').optional().isArray().withMessage('Custom amounts must be an array'),
  body('customAmounts.*').optional().isInt({ min: 16 }).withMessage('Each custom amount must be at least 16 satoshis'),
  body('sourceUTXOs').optional().isArray().withMessage('Source UTXOs must be an array'),
  body('metadata').optional().isObject().withMessage('Metadata must be an object')
];

const requestIdValidation = [
  param('requestId').isUUID().withMessage('Invalid request ID format')
];

const paginationValidation = [
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
  query('offset').optional().isInt({ min: 0 }).withMessage('Offset must be non-negative')
];

const validateFanoutValidation = [
  body('fanoutPattern').isIn(['equal', 'custom', 'random']).withMessage('Invalid fanout pattern'),
  body('outputCount').optional().isInt({ min: 1, max: 10000 }).withMessage('Output count must be between 1 and 10000'),
  body('totalAmount').optional().isInt({ min: 1000 }).withMessage('Total amount must be at least 1000 satoshis'),
  body('outputAmount').optional().isInt({ min: 16 }).withMessage('Output amount must be at least 16 satoshis'),
  body('customAmounts').optional().isArray().withMessage('Custom amounts must be an array')
];

/**
 * @swagger
 * components:
 *   schemas:
 *     UTXOFanoutRequest:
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
 *           enum: [pending, processing, completed, partial, failed, cancelled, expired]
 *         fanoutPattern:
 *           type: string
 *           enum: [equal, custom, random]
 *         fanoutType:
 *           type: string
 *           enum: [new-addresses, original-address]
 *         totalOutputAmount:
 *           type: number
 *           description: Total output amount in satoshis
 *         totalFee:
 *           type: number
 *           description: Total fee in satoshis
 *         transactionCount:
 *           type: number
 *           description: Number of transactions required
 *         successCount:
 *           type: number
 *           description: Number of successful transactions
 *         failureCount:
 *           type: number
 *           description: Number of failed transactions
 *         createdAt:
 *           type: string
 *           format: date-time
 *         expiresAt:
 *           type: string
 *           format: date-time
 */

/**
 * @swagger
 * /api/utxo-fanout/requests:
 *   post:
 *     summary: Create UTXO fanout request
 *     tags: [UTXO Fanout]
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
 *               - fanoutPattern
 *             properties:
 *               walletId:
 *                 type: string
 *                 format: uuid
 *                 description: Wallet ID to use for fanout
 *               fanoutPattern:
 *                 type: string
 *                 enum: [equal, custom, random]
 *                 description: Fanout distribution pattern
 *               fanoutType:
 *                 type: string
 *                 enum: [new-addresses, original-address]
 *                 description: Fanout type - new-addresses creates new addresses, original-address uses the source address
 *                 default: new-addresses
 *               outputCount:
 *                 type: number
 *                 minimum: 1
 *                 maximum: 10000
 *                 description: Number of outputs (for equal/random patterns)
 *               totalAmount:
 *                 type: number
 *                 minimum: 1000
 *                 description: Total amount to distribute (for random pattern)
 *               outputAmount:
 *                 type: number
 *                 minimum: 16
 *                 description: Amount per output (for equal pattern)
 *               customAmounts:
 *                 type: array
 *                 items:
 *                   type: number
 *                   minimum: 16
 *                 description: Custom amounts array (for custom pattern)
 *               sourceUTXOs:
 *                 type: array
 *                 description: Specific UTXOs to use (optional)
 *               metadata:
 *                 type: object
 *                 description: Additional metadata
 *     responses:
 *       201:
 *         description: UTXO fanout request created successfully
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
 *                       $ref: '#/components/schemas/UTXOFanoutRequest'
 */
router.post('/requests', createFanoutRequestValidation, validate, utxoFanoutController.createFanoutRequest);

/**
 * @swagger
 * /api/utxo-fanout/requests/{requestId}/execute:
 *   post:
 *     summary: Execute UTXO fanout request
 *     tags: [UTXO Fanout]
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
 *         description: UTXO fanout executed successfully
 */
router.post('/requests/:requestId/execute', requestIdValidation, validate, utxoFanoutController.executeFanoutRequest);

/**
 * @swagger
 * /api/utxo-fanout/requests:
 *   get:
 *     summary: Get user's UTXO fanout requests
 *     tags: [UTXO Fanout]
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
router.get('/requests', paginationValidation, validate, utxoFanoutController.getFanoutRequests);

/**
 * @swagger
 * /api/utxo-fanout/requests/{requestId}:
 *   get:
 *     summary: Get specific UTXO fanout request
 *     tags: [UTXO Fanout]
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
router.get('/requests/:requestId', requestIdValidation, validate, utxoFanoutController.getFanoutRequest);

/**
 * @swagger
 * /api/utxo-fanout/requests/{requestId}/cancel:
 *   post:
 *     summary: Cancel UTXO fanout request
 *     tags: [UTXO Fanout]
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
router.post('/requests/:requestId/cancel', requestIdValidation, validate, utxoFanoutController.cancelFanoutRequest);

/**
 * @swagger
 * /api/utxo-fanout/preview:
 *   post:
 *     summary: Preview UTXO fanout plan
 *     tags: [UTXO Fanout]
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
 *               - fanoutPattern
 *             properties:
 *               walletId:
 *                 type: string
 *                 format: uuid
 *               fanoutPattern:
 *                 type: string
 *                 enum: [equal, custom, random]
 *               fanoutType:
 *                 type: string
 *                 enum: [new-addresses, original-address]
 *                 default: new-addresses
 *               outputCount:
 *                 type: number
 *               totalAmount:
 *                 type: number
 *               outputAmount:
 *                 type: number
 *               customAmounts:
 *                 type: array
 *                 items:
 *                   type: number
 *     responses:
 *       200:
 *         description: Fanout plan generated successfully
 */
router.post('/preview', createFanoutRequestValidation, validate, utxoFanoutController.previewFanout);

/**
 * @swagger
 * /api/utxo-fanout/patterns:
 *   get:
 *     summary: Get available fanout patterns
 *     tags: [UTXO Fanout]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Fanout patterns retrieved successfully
 */
router.get('/patterns', utxoFanoutController.getFanoutPatterns);

/**
 * @swagger
 * /api/utxo-fanout/validate:
 *   post:
 *     summary: Validate fanout parameters
 *     tags: [UTXO Fanout]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - fanoutPattern
 *             properties:
 *               fanoutPattern:
 *                 type: string
 *                 enum: [equal, custom, random]
 *               outputCount:
 *                 type: number
 *               totalAmount:
 *                 type: number
 *               outputAmount:
 *                 type: number
 *               customAmounts:
 *                 type: array
 *                 items:
 *                   type: number
 *     responses:
 *       200:
 *         description: Validation completed
 */
router.post('/validate', validateFanoutValidation, validate, utxoFanoutController.validateFanout);

/**
 * @swagger
 * /api/utxo-fanout/stats:
 *   get:
 *     summary: Get UTXO fanout statistics
 *     tags: [UTXO Fanout]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: walletId
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Statistics retrieved successfully
 */
router.get('/stats', utxoFanoutController.getFanoutStats);

module.exports = router;
