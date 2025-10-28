const promClient = require('prom-client');
const logger = require('../utils/logger');

// Create a Registry to register the metrics
const register = new promClient.Registry();

// Add default metrics
promClient.collectDefaultMetrics({
  register,
  prefix: 'bsv_fee_delegator_'
});

// Custom metrics
const httpRequestDuration = new promClient.Histogram({
  name: 'bsv_fee_delegator_http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.1, 0.3, 0.5, 0.7, 1, 3, 5, 7, 10]
});

const httpRequestTotal = new promClient.Counter({
  name: 'bsv_fee_delegator_http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code']
});

const activeConnections = new promClient.Gauge({
  name: 'bsv_fee_delegator_active_connections',
  help: 'Number of active connections'
});

const websocketConnections = new promClient.Gauge({
  name: 'bsv_fee_delegator_websocket_connections',
  help: 'Number of active WebSocket connections'
});

const walletOperations = new promClient.Counter({
  name: 'bsv_fee_delegator_wallet_operations_total',
  help: 'Total number of wallet operations',
  labelNames: ['operation', 'status']
});

const feeDelegationRequests = new promClient.Counter({
  name: 'bsv_fee_delegator_fee_delegation_requests_total',
  help: 'Total number of fee delegation requests',
  labelNames: ['status']
});

const utxoFanoutRequests = new promClient.Counter({
  name: 'bsv_fee_delegator_utxo_fanout_requests_total',
  help: 'Total number of UTXO fanout requests',
  labelNames: ['status', 'pattern']
});

const blockchainApiCalls = new promClient.Counter({
  name: 'bsv_fee_delegator_blockchain_api_calls_total',
  help: 'Total number of blockchain API calls',
  labelNames: ['endpoint', 'status']
});

const redisOperations = new promClient.Counter({
  name: 'bsv_fee_delegator_redis_operations_total',
  help: 'Total number of Redis operations',
  labelNames: ['operation', 'status']
});

const authenticationAttempts = new promClient.Counter({
  name: 'bsv_fee_delegator_authentication_attempts_total',
  help: 'Total number of authentication attempts',
  labelNames: ['method', 'status']
});

const transactionBroadcasts = new promClient.Counter({
  name: 'bsv_fee_delegator_transaction_broadcasts_total',
  help: 'Total number of transaction broadcasts',
  labelNames: ['status']
});

const errorCount = new promClient.Counter({
  name: 'bsv_fee_delegator_errors_total',
  help: 'Total number of errors',
  labelNames: ['type', 'code']
});

// Register all metrics
register.registerMetric(httpRequestDuration);
register.registerMetric(httpRequestTotal);
register.registerMetric(activeConnections);
register.registerMetric(websocketConnections);
register.registerMetric(walletOperations);
register.registerMetric(feeDelegationRequests);
register.registerMetric(utxoFanoutRequests);
register.registerMetric(blockchainApiCalls);
register.registerMetric(redisOperations);
register.registerMetric(authenticationAttempts);
register.registerMetric(transactionBroadcasts);
register.registerMetric(errorCount);

// Middleware to collect HTTP metrics
const collectHttpMetrics = (req, res, next) => {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = (Date.now() - start) / 1000;
    const route = req.route ? req.route.path : req.path;
    
    httpRequestDuration
      .labels(req.method, route, res.statusCode)
      .observe(duration);
    
    httpRequestTotal
      .labels(req.method, route, res.statusCode)
      .inc();
  });
  
  next();
};

// Helper functions to increment metrics
const metrics = {
  // HTTP metrics
  recordHttpRequest: (method, route, statusCode, duration) => {
    httpRequestDuration.labels(method, route, statusCode).observe(duration);
    httpRequestTotal.labels(method, route, statusCode).inc();
  },

  // Connection metrics
  setActiveConnections: (count) => {
    activeConnections.set(count);
  },

  setWebsocketConnections: (count) => {
    websocketConnections.set(count);
  },

  // Wallet metrics
  recordWalletOperation: (operation, status) => {
    walletOperations.labels(operation, status).inc();
  },

  // Fee delegation metrics
  recordFeeDelegationRequest: (status) => {
    feeDelegationRequests.labels(status).inc();
  },

  // UTXO fanout metrics
  recordUtxoFanoutRequest: (status, pattern) => {
    utxoFanoutRequests.labels(status, pattern).inc();
  },

  // Blockchain API metrics
  recordBlockchainApiCall: (endpoint, status) => {
    blockchainApiCalls.labels(endpoint, status).inc();
  },

  // Redis metrics
  recordRedisOperation: (operation, status) => {
    redisOperations.labels(operation, status).inc();
  },

  // Authentication metrics
  recordAuthenticationAttempt: (method, status) => {
    authenticationAttempts.labels(method, status).inc();
  },

  // Transaction metrics
  recordTransactionBroadcast: (status) => {
    transactionBroadcasts.labels(status).inc();
  },

  // Error metrics
  recordError: (type, code) => {
    errorCount.labels(type, code).inc();
  }
};

// Setup metrics endpoint
const setupMetrics = (app) => {
  // Add HTTP metrics middleware
  app.use(collectHttpMetrics);

  // Metrics endpoint
  app.get('/metrics', async (req, res) => {
    try {
      res.set('Content-Type', register.contentType);
      const metricsData = await register.metrics();
      res.end(metricsData);
    } catch (error) {
      logger.logError(error, { action: 'metrics_endpoint' });
      res.status(500).end();
    }
  });

  // Health check endpoint for Prometheus
  app.get('/metrics/health', (req, res) => {
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      metrics: {
        registered: register.getMetricsAsArray().length,
        contentType: register.contentType
      }
    });
  });

  logger.info(`📊 Metrics endpoint available at http://localhost:${process.env.PORT || 3001}/metrics`);
};

module.exports = {
  setupMetrics,
  metrics,
  register,
  collectHttpMetrics
};
