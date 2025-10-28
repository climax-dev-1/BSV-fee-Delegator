const express = require('express');
const { param, query } = require('express-validator');
const whatsOnChainService = require('../services/whatsOnChainService');
const { authenticateToken, validateSession, optionalAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validation');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

// Apply optional authentication (some endpoints can be public)
router.use(optionalAuth);

// Validation rules
const addressValidation = [
  param('address').isLength({ min: 26, max: 35 }).withMessage('Invalid address format')
];

const txidValidation = [
  param('txid').isLength({ min: 64, max: 64 }).withMessage('Invalid transaction ID format')
];

const blockHashValidation = [
  param('blockHash').isLength({ min: 64, max: 64 }).withMessage('Invalid block hash format')
];

const heightValidation = [
  param('height').isInt({ min: 0 }).withMessage('Invalid block height')
];

const paginationValidation = [
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
  query('offset').optional().isInt({ min: 0 }).withMessage('Offset must be non-negative')
];

/**
 * @swagger
 * /api/blockchain/info:
 *   get:
 *     summary: Get blockchain information
 *     tags: [Blockchain]
 *     responses:
 *       200:
 *         description: Blockchain info retrieved successfully
 */
router.get('/info', asyncHandler(async (req, res) => {
  const chainInfo = await whatsOnChainService.getChainInfo();
  
  res.json({
    success: true,
    data: { chainInfo }
  });
}));

/**
 * @swagger
 * /api/blockchain/address/{address}/info:
 *   get:
 *     summary: Get address information
 *     tags: [Blockchain]
 *     parameters:
 *       - in: path
 *         name: address
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Address info retrieved successfully
 */
router.get('/address/:address/info', addressValidation, validate, asyncHandler(async (req, res) => {
  const { address } = req.params;
  const addressInfo = await whatsOnChainService.getAddressInfo(address);
  
  res.json({
    success: true,
    data: { addressInfo }
  });
}));

/**
 * @swagger
 * /api/blockchain/address/{address}/balance:
 *   get:
 *     summary: Get address balance
 *     tags: [Blockchain]
 *     parameters:
 *       - in: path
 *         name: address
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Address balance retrieved successfully
 */
router.get('/address/:address/balance', addressValidation, validate, asyncHandler(async (req, res) => {
  const { address } = req.params;
  const balance = await whatsOnChainService.getAddressBalance(address);
  
  res.json({
    success: true,
    data: { balance }
  });
}));

/**
 * @swagger
 * /api/blockchain/address/{address}/history:
 *   get:
 *     summary: Get address transaction history
 *     tags: [Blockchain]
 *     parameters:
 *       - in: path
 *         name: address
 *         required: true
 *         schema:
 *           type: string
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
 *         description: Address history retrieved successfully
 */
router.get('/address/:address/history', addressValidation, paginationValidation, validate, asyncHandler(async (req, res) => {
  const { address } = req.params;
  const { limit = 50, offset = 0 } = req.query;
  
  const history = await whatsOnChainService.getAddressHistory(address, parseInt(limit), parseInt(offset));
  
  res.json({
    success: true,
    data: { history }
  });
}));

/**
 * @swagger
 * /api/blockchain/address/{address}/utxos:
 *   get:
 *     summary: Get address UTXOs
 *     tags: [Blockchain]
 *     parameters:
 *       - in: path
 *         name: address
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Address UTXOs retrieved successfully
 */
router.get('/address/:address/utxos', addressValidation, validate, asyncHandler(async (req, res) => {
  const { address } = req.params;
  const utxos = await whatsOnChainService.getAddressUTXOs(address);
  
  res.json({
    success: true,
    data: { utxos }
  });
}));

/**
 * @swagger
 * /api/blockchain/tx/{txid}:
 *   get:
 *     summary: Get transaction details
 *     tags: [Blockchain]
 *     parameters:
 *       - in: path
 *         name: txid
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Transaction retrieved successfully
 */
router.get('/tx/:txid', txidValidation, validate, asyncHandler(async (req, res) => {
  const { txid } = req.params;
  const transaction = await whatsOnChainService.getTransaction(txid);
  
  res.json({
    success: true,
    data: { transaction }
  });
}));

/**
 * @swagger
 * /api/blockchain/tx/{txid}/hex:
 *   get:
 *     summary: Get transaction hex
 *     tags: [Blockchain]
 *     parameters:
 *       - in: path
 *         name: txid
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Transaction hex retrieved successfully
 */
router.get('/tx/:txid/hex', txidValidation, validate, asyncHandler(async (req, res) => {
  const { txid } = req.params;
  const hex = await whatsOnChainService.getTransactionHex(txid);
  
  res.json({
    success: true,
    data: { hex }
  });
}));

/**
 * @swagger
 * /api/blockchain/tx/{txid}/proof:
 *   get:
 *     summary: Get transaction merkle proof
 *     tags: [Blockchain]
 *     parameters:
 *       - in: path
 *         name: txid
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Transaction proof retrieved successfully
 */
router.get('/tx/:txid/proof', txidValidation, validate, asyncHandler(async (req, res) => {
  const { txid } = req.params;
  const proof = await whatsOnChainService.getTransactionMerkleProof(txid);
  
  res.json({
    success: true,
    data: { proof }
  });
}));

/**
 * @swagger
 * /api/blockchain/block/{blockHash}:
 *   get:
 *     summary: Get block information
 *     tags: [Blockchain]
 *     parameters:
 *       - in: path
 *         name: blockHash
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Block retrieved successfully
 */
router.get('/block/:blockHash', blockHashValidation, validate, asyncHandler(async (req, res) => {
  const { blockHash } = req.params;
  const block = await whatsOnChainService.getBlock(blockHash);
  
  res.json({
    success: true,
    data: { block }
  });
}));

/**
 * @swagger
 * /api/blockchain/block/height/{height}:
 *   get:
 *     summary: Get block by height
 *     tags: [Blockchain]
 *     parameters:
 *       - in: path
 *         name: height
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Block retrieved successfully
 */
router.get('/block/height/:height', heightValidation, validate, asyncHandler(async (req, res) => {
  const { height } = req.params;
  const block = await whatsOnChainService.getBlockByHeight(parseInt(height));
  
  res.json({
    success: true,
    data: { block }
  });
}));

/**
 * @swagger
 * /api/blockchain/mempool/info:
 *   get:
 *     summary: Get mempool information
 *     tags: [Blockchain]
 *     responses:
 *       200:
 *         description: Mempool info retrieved successfully
 */
router.get('/mempool/info', asyncHandler(async (req, res) => {
  const mempoolInfo = await whatsOnChainService.getMempoolInfo();
  
  res.json({
    success: true,
    data: { mempoolInfo }
  });
}));

/**
 * @swagger
 * /api/blockchain/fees:
 *   get:
 *     summary: Get fee quotes
 *     tags: [Blockchain]
 *     responses:
 *       200:
 *         description: Fee quotes retrieved successfully
 */
router.get('/fees', asyncHandler(async (req, res) => {
  const feeQuotes = await whatsOnChainService.getFeeQuotes();
  
  res.json({
    success: true,
    data: { feeQuotes }
  });
}));

/**
 * @swagger
 * /api/blockchain/rates:
 *   get:
 *     summary: Get exchange rates
 *     tags: [Blockchain]
 *     responses:
 *       200:
 *         description: Exchange rates retrieved successfully
 */
router.get('/rates', asyncHandler(async (req, res) => {
  const rates = await whatsOnChainService.getExchangeRates();
  
  res.json({
    success: true,
    data: { rates }
  });
}));

/**
 * @swagger
 * /api/blockchain/health:
 *   get:
 *     summary: Check blockchain service health
 *     tags: [Blockchain]
 *     responses:
 *       200:
 *         description: Health check completed
 */
router.get('/health', asyncHandler(async (req, res) => {
  const health = await whatsOnChainService.healthCheck();
  
  res.json({
    success: true,
    data: { health }
  });
}));

module.exports = router;
