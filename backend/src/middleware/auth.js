const jwt = require('jsonwebtoken');
const { utils: redisUtils } = require('../config/redis');
const logger = require('../utils/logger');

// JWT token verification middleware
const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      return res.status(401).json({
        error: 'Access token required',
        code: 'TOKEN_MISSING'
      });
    }

    // Verify JWT token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Check if token is blacklisted
    const isBlacklisted = await redisUtils.exists(`blacklist:${token}`);
    if (isBlacklisted) {
      return res.status(401).json({
        error: 'Token has been revoked',
        code: 'TOKEN_REVOKED'
      });
    }

    // Check if user session exists in Redis
    const userSession = await redisUtils.get(`session:${decoded.userId}`);
    if (!userSession) {
      return res.status(401).json({
        error: 'Session expired',
        code: 'SESSION_EXPIRED'
      });
    }

    // Attach user info to request
    req.user = {
      id: decoded.userId,
      email: decoded.email,
      role: decoded.role,
      sessionId: decoded.sessionId
    };

    // Update last activity
    userSession.lastActivity = new Date().toISOString();
    await redisUtils.setex(`session:${decoded.userId}`, 7 * 24 * 60 * 60, userSession);

    logger.logAuth(decoded.userId, 'token_verified', {
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });

    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        error: 'Invalid token',
        code: 'TOKEN_INVALID'
      });
    }
    
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        error: 'Token expired',
        code: 'TOKEN_EXPIRED'
      });
    }

    logger.logError(error, { middleware: 'authenticateToken' });
    return res.status(500).json({
      error: 'Authentication error',
      code: 'AUTH_ERROR'
    });
  }
};

// Role-based authorization middleware
const authorize = (roles = []) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        code: 'AUTH_REQUIRED'
      });
    }

    if (roles.length && !roles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Insufficient permissions',
        code: 'INSUFFICIENT_PERMISSIONS',
        required: roles,
        current: req.user.role
      });
    }

    next();
  };
};

// Optional authentication middleware (doesn't fail if no token)
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      return next();
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Check if token is blacklisted
    const isBlacklisted = await redisUtils.exists(`blacklist:${token}`);
    if (isBlacklisted) {
      return next();
    }

    // Check if user session exists
    const userSession = await redisUtils.get(`session:${decoded.userId}`);
    if (!userSession) {
      return next();
    }

    req.user = {
      id: decoded.userId,
      email: decoded.email,
      role: decoded.role,
      sessionId: decoded.sessionId
    };

    next();
  } catch (error) {
    // Ignore errors in optional auth
    next();
  }
};

// API key authentication middleware
const authenticateApiKey = async (req, res, next) => {
  try {
    const apiKey = req.headers['x-api-key'];

    if (!apiKey) {
      return res.status(401).json({
        error: 'API key required',
        code: 'API_KEY_MISSING'
      });
    }

    // Check if API key exists and is valid
    const keyData = await redisUtils.get(`apikey:${apiKey}`);
    if (!keyData) {
      return res.status(401).json({
        error: 'Invalid API key',
        code: 'API_KEY_INVALID'
      });
    }

    // Check if API key is active
    if (!keyData.active) {
      return res.status(401).json({
        error: 'API key is disabled',
        code: 'API_KEY_DISABLED'
      });
    }

    // Check rate limits for API key
    const rateLimitKey = `ratelimit:apikey:${apiKey}`;
    const currentCount = await redisUtils.get(rateLimitKey) || 0;
    
    if (currentCount >= keyData.rateLimit) {
      return res.status(429).json({
        error: 'API key rate limit exceeded',
        code: 'RATE_LIMIT_EXCEEDED'
      });
    }

    // Increment rate limit counter
    await redisUtils.setex(rateLimitKey, 3600, currentCount + 1); // 1 hour window

    // Attach API key info to request
    req.apiKey = {
      id: keyData.id,
      userId: keyData.userId,
      name: keyData.name,
      permissions: keyData.permissions
    };

    // Update last used timestamp
    await redisUtils.hset(`apikey:${apiKey}`, 'lastUsed', new Date().toISOString());

    logger.info('API Key Authentication', {
      keyId: keyData.id,
      userId: keyData.userId,
      ip: req.ip
    });

    next();
  } catch (error) {
    logger.logError(error, { middleware: 'authenticateApiKey' });
    return res.status(500).json({
      error: 'API key authentication error',
      code: 'API_KEY_AUTH_ERROR'
    });
  }
};

// Session validation middleware
const validateSession = async (req, res, next) => {
  try {
    if (!req.user) {
      return next();
    }

    const sessionData = await redisUtils.get(`session:${req.user.id}`);
    
    if (!sessionData || !sessionData.active) {
      return res.status(401).json({
        error: 'Session invalid or expired',
        code: 'SESSION_INVALID'
      });
    }

    // Check session timeout
    const lastActivity = new Date(sessionData.lastActivity);
    const sessionTimeout = 24 * 60 * 60 * 1000; // 24 hours
    
    if (Date.now() - lastActivity.getTime() > sessionTimeout) {
      // Clean up expired session
      await redisUtils.del(`session:${req.user.id}`);
      
      return res.status(401).json({
        error: 'Session expired due to inactivity',
        code: 'SESSION_TIMEOUT'
      });
    }

    next();
  } catch (error) {
    logger.logError(error, { middleware: 'validateSession' });
    return res.status(500).json({
      error: 'Session validation error',
      code: 'SESSION_VALIDATION_ERROR'
    });
  }
};

module.exports = {
  authenticateToken,
  authorize,
  optionalAuth,
  authenticateApiKey,
  validateSession
};
