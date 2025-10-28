require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const http = require('http');
const socketIo = require('socket.io');
const rateLimit = require('express-rate-limit');

const logger = require('./utils/logger');
const redisClient = require('./config/redis');
const routes = require('./routes');
const { errorHandler } = require('./middleware/errorHandler');
const { setupSwagger } = require('./config/swagger');
const { setupMetrics } = require('./config/metrics');
const { setupWebSocket } = require('./websocket/socketHandler');
const utxoSyncJob = require('./jobs/utxoSyncJob');
// const createDefaultUser = require('./utils/createDefaultUser');

const app = express();
const server = http.createServer(app);

// Initialize Socket.IO
const io = socketIo(server, {
  cors: {
    origin: process.env.CORS_ORIGIN || "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Setup WebSocket handlers
setupWebSocket(io);

// Make io available throughout the app
app.set('io', io);

// Security middleware
app.use(helmet());
app.use(compression());

// CORS configuration
app.use(cors({
  origin: process.env.CORS_ORIGIN || "http://localhost:3000",
  credentials: true
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
  message: {
    error: 'Too many requests from this IP, please try again later.'
  }
});
app.use('/api', limiter);

// Logging
app.use(morgan('combined', { stream: { write: message => logger.info(message.trim()) } }));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV
  });
});

// Setup API documentation
setupSwagger(app);

// Setup metrics
if (process.env.ENABLE_METRICS === 'true') {
  setupMetrics(app);
}

// API routes
app.use('/api', routes);

// Error handling middleware
app.use(errorHandler);

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    error: 'Route not found',
    path: req.originalUrl
  });
});

const PORT = process.env.PORT || 3001;
const HOST = process.env.HOST || 'localhost';

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down gracefully');
  
  // Stop UTXO sync job
  utxoSyncJob.stop();
  
  server.close(() => {
    logger.info('HTTP server closed');
    
    // Close Redis connection
    redisClient.quit().then(() => {
      logger.info('Redis connection closed');
      process.exit(0);
    }).catch((err) => {
      logger.error('Error closing Redis connection:', err);
      process.exit(1);
    });
  });
});

process.on('SIGINT', async () => {
  logger.info('SIGINT received, shutting down gracefully');
  
  // Stop UTXO sync job
  utxoSyncJob.stop();
  
  server.close(() => {
    logger.info('HTTP server closed');
    
    // Close Redis connection
    redisClient.quit().then(() => {
      logger.info('Redis connection closed');
      process.exit(0);
    }).catch((err) => {
      logger.error('Error closing Redis connection:', err);
      process.exit(1);
    });
  });
});

// Start server
server.listen(PORT, HOST, async () => {
  logger.info(`🚀 BSV Fee Delegator Platform server running on http://${HOST}:${PORT}`);
  logger.info(`📚 API Documentation available at http://${HOST}:${PORT}/api-docs`);
  logger.info(`🔧 Environment: ${process.env.NODE_ENV}`);
  
  // Test Redis connection
  try {
    await redisClient.ping();
    logger.info('✅ Redis connection established');
  } catch (error) {
    logger.error('❌ Redis connection failed:', error.message);
  }

  // Start UTXO sync job
  try {
    utxoSyncJob.start();
    logger.info('✅ UTXO sync job started');
  } catch (error) {
    logger.error('❌ Failed to start UTXO sync job:', error.message);
  }
});

module.exports = { app, server, io };
