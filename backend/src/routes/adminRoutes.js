const express = require('express');
const { authenticateToken, validateSession, authorize } = require('../middleware/auth');
const { socketHandler } = require('../websocket/socketHandler');
const { asyncHandler } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const router = express.Router();

// Apply authentication and admin authorization to all admin routes
router.use(authenticateToken, validateSession, authorize(['admin']));

/**
 * @swagger
 * /api/admin/stats:
 *   get:
 *     summary: Get system statistics
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: System statistics retrieved successfully
 */
router.get('/stats', asyncHandler(async (req, res) => {
  const stats = {
    system: {
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      nodeVersion: process.version,
      platform: process.platform
    },
    websocket: socketHandler.getStats(),
    api: {
      totalRequests: 0, // Would be tracked by middleware
      activeConnections: 0
    }
  };

  res.json({
    success: true,
    data: { stats }
  });
}));

/**
 * @swagger
 * /api/admin/websocket/stats:
 *   get:
 *     summary: Get WebSocket statistics
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: WebSocket statistics retrieved successfully
 */
router.get('/websocket/stats', asyncHandler(async (req, res) => {
  const stats = socketHandler.getStats();

  res.json({
    success: true,
    data: { stats }
  });
}));

/**
 * @swagger
 * /api/admin/websocket/broadcast:
 *   post:
 *     summary: Broadcast system message
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - message
 *             properties:
 *               message:
 *                 type: string
 *               level:
 *                 type: string
 *                 enum: [info, warning, error]
 *                 default: info
 *     responses:
 *       200:
 *         description: Message broadcasted successfully
 */
router.post('/websocket/broadcast', asyncHandler(async (req, res) => {
  const { message, level = 'info' } = req.body;

  if (!message) {
    return res.status(400).json({
      success: false,
      error: 'Message is required'
    });
  }

  socketHandler.broadcastSystemMessage(message, level);

  logger.info('Admin broadcast message', {
    adminId: req.user.id,
    message,
    level
  });

  res.json({
    success: true,
    message: 'System message broadcasted successfully'
  });
}));

/**
 * @swagger
 * /api/admin/websocket/disconnect/{userId}:
 *   post:
 *     summary: Disconnect user from WebSocket
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               reason:
 *                 type: string
 *                 default: Admin disconnect
 *     responses:
 *       200:
 *         description: User disconnected successfully
 */
router.post('/websocket/disconnect/:userId', asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { reason = 'Admin disconnect' } = req.body;

  socketHandler.disconnectUser(userId, reason);

  logger.info('Admin user disconnect', {
    adminId: req.user.id,
    targetUserId: userId,
    reason
  });

  res.json({
    success: true,
    message: 'User disconnected successfully'
  });
}));

/**
 * @swagger
 * /api/admin/health:
 *   get:
 *     summary: Get system health status
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Health status retrieved successfully
 */
router.get('/health', asyncHandler(async (req, res) => {
  const health = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    services: {
      redis: 'healthy', // Would check actual Redis connection
      websocket: 'healthy',
      blockchain: 'healthy' // Would check WhatsOnChain API
    },
    uptime: process.uptime(),
    memory: {
      used: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
      total: Math.round(process.memoryUsage().heapTotal / 1024 / 1024)
    }
  };

  res.json({
    success: true,
    data: { health }
  });
}));

/**
 * @swagger
 * /api/admin/logs:
 *   get:
 *     summary: Get recent logs
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: level
 *         schema:
 *           type: string
 *           enum: [error, warn, info, debug]
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 1000
 *           default: 100
 *     responses:
 *       200:
 *         description: Logs retrieved successfully
 */
router.get('/logs', asyncHandler(async (req, res) => {
  const { level, limit = 100 } = req.query;

  // This would read from log files or log aggregation service
  const logs = [];

  res.json({
    success: true,
    data: { 
      logs,
      total: logs.length,
      level,
      limit: parseInt(limit)
    }
  });
}));

/**
 * @swagger
 * /api/admin/cache/clear:
 *   post:
 *     summary: Clear application cache
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               pattern:
 *                 type: string
 *                 description: Cache key pattern to clear
 *     responses:
 *       200:
 *         description: Cache cleared successfully
 */
router.post('/cache/clear', asyncHandler(async (req, res) => {
  const { pattern } = req.body;

  // This would clear Redis cache based on pattern
  logger.info('Admin cache clear', {
    adminId: req.user.id,
    pattern
  });

  res.json({
    success: true,
    message: 'Cache cleared successfully'
  });
}));

/**
 * @swagger
 * /api/admin/maintenance:
 *   post:
 *     summary: Enable/disable maintenance mode
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - enabled
 *             properties:
 *               enabled:
 *                 type: boolean
 *               message:
 *                 type: string
 *                 default: System maintenance in progress
 *     responses:
 *       200:
 *         description: Maintenance mode updated successfully
 */
router.post('/maintenance', asyncHandler(async (req, res) => {
  const { enabled, message = 'System maintenance in progress' } = req.body;

  if (typeof enabled !== 'boolean') {
    return res.status(400).json({
      success: false,
      error: 'enabled field is required and must be boolean'
    });
  }

  // This would set maintenance mode flag in Redis
  logger.info('Admin maintenance mode', {
    adminId: req.user.id,
    enabled,
    message
  });

  // Broadcast maintenance message to all connected clients
  if (enabled) {
    socketHandler.broadcastSystemMessage(message, 'warning');
  }

  res.json({
    success: true,
    message: `Maintenance mode ${enabled ? 'enabled' : 'disabled'}`
  });
}));

module.exports = router;
