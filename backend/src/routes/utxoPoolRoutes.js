const express = require('express');
const { body, param, query } = require('express-validator');
const utxoPoolController = require('../controllers/utxoPoolController');
const { authenticateToken, validateSession, requireAdmin } = require('../middleware/auth');
const { validate } = require('../middleware/validation');

const router = express.Router();

// Apply authentication to all UTXO pool routes
router.use(authenticateToken, validateSession);

// Validation rules
const syncWalletValidation = [
  param('walletId').isUUID().withMessage('Valid wallet ID is required')
];

const reserveUTXOsValidation = [
  body('amount').isInt({ min: 16 }).withMessage('Amount must be at least 16 satoshis'),
  body('maxUTXOs').optional().isInt({ min: 1, max: 100 }).withMessage('Max UTXOs must be between 1 and 100')
];

const utxoKeysValidation = [
  body('utxoKeys').isArray({ min: 1 }).withMessage('UTXO keys array is required'),
  body('utxoKeys.*').matches(/^[a-f0-9]{64}:\d+$/).withMessage('Invalid UTXO key format')
];

/**
 * @swagger
 * components:
 *   schemas:
 *     UTXOPoolStats:
 *       type: object
 *       properties:
 *         totalUTXOs:
 *           type: number
 *           description: Total number of UTXOs in pool
 *         totalAmount:
 *           type: number
 *           description: Total amount in satoshis
 *         availableUTXOs:
 *           type: number
 *           description: Number of available UTXOs
 *         reservedUTXOs:
 *           type: number
 *           description: Number of reserved UTXOs
 *         lastUpdated:
 *           type: string
 *           format: date-time
 */

/**
 * @swagger
 * /api/utxo-pool/stats:
 *   get:
 *     summary: Get UTXO pool statistics
 *     tags: [UTXO Pool]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Pool statistics retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     stats:
 *                       $ref: '#/components/schemas/UTXOPoolStats'
 */
router.get('/stats', utxoPoolController.getPoolStats);

/**
 * @swagger
 * /api/utxo-pool/sync/wallet/{walletId}:
 *   post:
 *     summary: Sync specific wallet UTXOs to pool
 *     tags: [UTXO Pool]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: walletId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Wallet UTXOs synced successfully
 */
router.post('/sync/wallet/:walletId', syncWalletValidation, validate, utxoPoolController.syncWalletUTXOs);

/**
 * @swagger
 * /api/utxo-pool/sync/all:
 *   post:
 *     summary: Sync all user wallets to pool
 *     tags: [UTXO Pool]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: All user wallets synced successfully
 */
router.post('/sync/all', utxoPoolController.syncAllUserWallets);

/**
 * @swagger
 * /api/utxo-pool/available:
 *   get:
 *     summary: Get available UTXOs from pool
 *     tags: [UTXO Pool]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: minAmount
 *         schema:
 *           type: number
 *           minimum: 16
 *           default: 16
 *       - in: query
 *         name: maxAmount
 *         schema:
 *           type: number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: number
 *           minimum: 1
 *           maximum: 100
 *           default: 50
 *     responses:
 *       200:
 *         description: Available UTXOs retrieved successfully
 */
router.get('/available', utxoPoolController.getAvailableUTXOs);

/**
 * @swagger
 * /api/utxo-pool/reserve:
 *   post:
 *     summary: Reserve UTXOs for fee delegation
 *     tags: [UTXO Pool]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - amount
 *             properties:
 *               amount:
 *                 type: number
 *                 minimum: 16
 *                 description: Total amount needed in satoshis
 *               maxUTXOs:
 *                 type: number
 *                 minimum: 1
 *                 maximum: 100
 *                 default: 5
 *                 description: Maximum number of UTXOs to reserve
 *     responses:
 *       200:
 *         description: UTXOs reserved successfully
 */
router.post('/reserve', reserveUTXOsValidation, validate, utxoPoolController.reserveUTXOs);

/**
 * @swagger
 * /api/utxo-pool/release:
 *   post:
 *     summary: Release reserved UTXOs back to pool
 *     tags: [UTXO Pool]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - utxoKeys
 *             properties:
 *               utxoKeys:
 *                 type: array
 *                 items:
 *                   type: string
 *                   pattern: '^[a-f0-9]{64}:\d+$'
 *                 description: Array of UTXO keys to release
 *     responses:
 *       200:
 *         description: UTXOs released successfully
 */
router.post('/release', utxoKeysValidation, validate, utxoPoolController.releaseUTXOs);

/**
 * @swagger
 * /api/utxo-pool/remove:
 *   post:
 *     summary: Remove spent UTXOs from pool
 *     tags: [UTXO Pool]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - utxoKeys
 *             properties:
 *               utxoKeys:
 *                 type: array
 *                 items:
 *                   type: string
 *                   pattern: '^[a-f0-9]{64}:\d+$'
 *                 description: Array of spent UTXO keys to remove
 *     responses:
 *       200:
 *         description: Spent UTXOs removed successfully
 */
router.post('/remove', utxoKeysValidation, validate, utxoPoolController.removeSpentUTXOs);

/**
 * @swagger
 * /api/utxo-pool/sync/status:
 *   get:
 *     summary: Get UTXO sync job status
 *     tags: [UTXO Pool]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Sync status retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     lastRun:
 *                       type: object
 *                       properties:
 *                         timestamp:
 *                           type: string
 *                           format: date-time
 *                         duration:
 *                           type: number
 *                         results:
 *                           type: object
 *                     poolStats:
 *                       $ref: '#/components/schemas/UTXOPoolStats'
 *                     isRunning:
 *                       type: boolean
 *                     nextRun:
 *                       type: string
 *                       format: date-time
 */
router.get('/sync/status', utxoPoolController.getSyncStatus);

/**
 * @swagger
 * /api/utxo-pool/sync/trigger:
 *   post:
 *     summary: Trigger manual UTXO sync
 *     tags: [UTXO Pool]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Sync triggered successfully
 *       409:
 *         description: Sync already running
 */
router.post('/sync/trigger', utxoPoolController.triggerManualSync);

/**
 * @swagger
 * /api/utxo-pool/stats/recalculate:
 *   post:
 *     summary: Recalculate pool statistics
 *     tags: [UTXO Pool]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Statistics recalculated successfully
 */
router.post('/stats/recalculate', utxoPoolController.recalculateStats);

module.exports = router;
