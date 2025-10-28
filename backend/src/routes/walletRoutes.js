const express = require('express');
const { body, param, query } = require('express-validator');
const walletController = require('../controllers/walletController');
const { authenticateToken, validateSession } = require('../middleware/auth');
const { validate } = require('../middleware/validation');

const router = express.Router();

// Apply authentication to all wallet routes
router.use(authenticateToken, validateSession);

// Validation rules
const createWalletValidation = [
  body('name').optional().trim().isLength({ min: 1, max: 100 }).withMessage('Wallet name must be 1-100 characters'),
  body('passphrase').optional().isString().withMessage('Passphrase must be a string')
];

const importWalletValidation = [
  body('mnemonic').notEmpty().withMessage('Mnemonic is required'),
  body('name').optional().trim().isLength({ min: 1, max: 100 }).withMessage('Wallet name must be 1-100 characters'),
  body('passphrase').optional().isString().withMessage('Passphrase must be a string')
];

const importXprvValidation = [
  body('xprv').notEmpty().withMessage('Extended private key (xprv) is required'),
  body('name').optional().trim().isLength({ min: 1, max: 100 }).withMessage('Wallet name must be 1-100 characters')
];

const generateAddressValidation = [
  body('isChange').optional().isBoolean().withMessage('isChange must be a boolean')
];

const walletIdValidation = [
  param('walletId').isUUID().withMessage('Invalid wallet ID format')
];

const paginationValidation = [
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
  query('offset').optional().isInt({ min: 0 }).withMessage('Offset must be non-negative')
];

/**
 * @swagger
 * components:
 *   schemas:
 *     Wallet:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           description: Wallet ID
 *         userId:
 *           type: string
 *           description: Owner user ID
 *         name:
 *           type: string
 *           description: Wallet name
 *         type:
 *           type: string
 *           enum: [HD]
 *           description: Wallet type
 *         balance:
 *           type: number
 *           description: Confirmed balance in satoshis
 *         unconfirmedBalance:
 *           type: number
 *           description: Unconfirmed balance in satoshis
 *         addressIndex:
 *           type: number
 *           description: Current address index
 *         createdAt:
 *           type: string
 *           format: date-time
 *         updatedAt:
 *           type: string
 *           format: date-time
 */

/**
 * @swagger
 * /api/wallets:
 *   post:
 *     summary: Create a new HD wallet
 *     tags: [Wallets]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *                 description: Wallet name
 *                 default: Default Wallet
 *               passphrase:
 *                 type: string
 *                 description: Optional passphrase for additional security
 *     responses:
 *       201:
 *         description: Wallet created successfully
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
 *                     wallet:
 *                       $ref: '#/components/schemas/Wallet'
 */
router.post('/', createWalletValidation, validate, walletController.createWallet);

/**
 * @swagger
 * /api/wallets/import:
 *   post:
 *     summary: Import wallet from mnemonic
 *     tags: [Wallets]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - mnemonic
 *             properties:
 *               mnemonic:
 *                 type: string
 *                 description: BIP39 mnemonic phrase
 *               name:
 *                 type: string
 *                 description: Wallet name
 *                 default: Imported Wallet
 *               passphrase:
 *                 type: string
 *                 description: Optional passphrase
 *     responses:
 *       200:
 *         description: Wallet imported successfully
 */
router.post('/import', importWalletValidation, validate, walletController.importWallet);

/**
 * @swagger
 * /api/wallets/import-xprv:
 *   post:
 *     summary: Import wallet from extended private key (xprv)
 *     tags: [Wallets]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - xprv
 *             properties:
 *               xprv:
 *                 type: string
 *                 description: Extended private key (xprv)
 *               name:
 *                 type: string
 *                 description: Wallet name
 *                 default: Imported Wallet (xprv)
 *     responses:
 *       200:
 *         description: Wallet imported from xprv successfully
 */
router.post('/import-xprv', importXprvValidation, validate, walletController.importWalletFromXprv);

/**
 * @swagger
 * /api/wallets:
 *   get:
 *     summary: Get all user wallets
 *     tags: [Wallets]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Wallets retrieved successfully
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
 *                     wallets:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/Wallet'
 */
router.get('/', walletController.getWallets);

/**
 * @swagger
 * /api/wallets/{walletId}:
 *   get:
 *     summary: Get specific wallet
 *     tags: [Wallets]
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
 *         description: Wallet retrieved successfully
 */
router.get('/:walletId', walletIdValidation, validate, walletController.getWallet);

/**
 * @swagger
 * /api/wallets/{walletId}/addresses:
 *   post:
 *     summary: Generate new address
 *     tags: [Wallets]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: walletId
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
 *               isChange:
 *                 type: boolean
 *                 description: Generate change address
 *                 default: false
 *     responses:
 *       200:
 *         description: Address generated successfully
 */
router.post('/:walletId/addresses', walletIdValidation, generateAddressValidation, validate, walletController.generateAddress);

/**
 * @swagger
 * /api/wallets/{walletId}/balance:
 *   put:
 *     summary: Update wallet balance
 *     tags: [Wallets]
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
 *         description: Balance updated successfully
 */
router.put('/:walletId/balance', walletIdValidation, validate, walletController.updateBalance);

/**
 * @swagger
 * /api/wallets/{walletId}/utxos:
 *   get:
 *     summary: Get wallet UTXOs
 *     tags: [Wallets]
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
 *         description: UTXOs retrieved successfully
 */
router.get('/:walletId/utxos', walletIdValidation, validate, walletController.getUTXOs);

/**
 * @swagger
 * /api/wallets/{walletId}/transactions:
 *   get:
 *     summary: Get wallet transactions
 *     tags: [Wallets]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: walletId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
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
 *         description: Transactions retrieved successfully
 */
router.get('/:walletId/transactions', walletIdValidation, paginationValidation, validate, walletController.getTransactions);

/**
 * @swagger
 * /api/wallets/{walletId}/stats:
 *   get:
 *     summary: Get wallet statistics
 *     tags: [Wallets]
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
 *         description: Statistics retrieved successfully
 */
router.get('/:walletId/stats', walletIdValidation, validate, walletController.getStats);

/**
 * @swagger
 * /api/wallets/{walletId}:
 *   delete:
 *     summary: Delete wallet
 *     tags: [Wallets]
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
 *         description: Wallet deleted successfully
 */
router.delete('/:walletId', walletIdValidation, validate, walletController.deleteWallet);

module.exports = router;
