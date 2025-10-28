const logger = require('../utils/logger');

const errorHandler = (err, req, res, next) => {
  // Log the error
  logger.logError(err, {
    url: req.originalUrl,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    userId: req.user?.id
  });

  // Default error response
  let error = {
    message: 'Internal Server Error',
    status: 500,
    code: 'INTERNAL_ERROR'
  };

  // Handle different types of errors
  if (err.name === 'ValidationError') {
    error = {
      message: 'Validation Error',
      status: 400,
      code: 'VALIDATION_ERROR',
      details: err.details || err.message
    };
  } else if (err.name === 'CastError') {
    error = {
      message: 'Invalid ID format',
      status: 400,
      code: 'INVALID_ID'
    };
  } else if (err.code === 11000) {
    error = {
      message: 'Duplicate field value',
      status: 400,
      code: 'DUPLICATE_FIELD'
    };
  } else if (err.name === 'JsonWebTokenError') {
    error = {
      message: 'Invalid token',
      status: 401,
      code: 'INVALID_TOKEN'
    };
  } else if (err.name === 'TokenExpiredError') {
    error = {
      message: 'Token expired',
      status: 401,
      code: 'TOKEN_EXPIRED'
    };
  } else if (err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      error = {
        message: 'File too large',
        status: 400,
        code: 'FILE_TOO_LARGE'
      };
    } else if (err.code === 'LIMIT_FILE_COUNT') {
      error = {
        message: 'Too many files',
        status: 400,
        code: 'TOO_MANY_FILES'
      };
    } else {
      error = {
        message: 'File upload error',
        status: 400,
        code: 'FILE_UPLOAD_ERROR'
      };
    }
  } else if (err.type === 'entity.parse.failed') {
    error = {
      message: 'Invalid JSON payload',
      status: 400,
      code: 'INVALID_JSON'
    };
  } else if (err.type === 'entity.too.large') {
    error = {
      message: 'Payload too large',
      status: 413,
      code: 'PAYLOAD_TOO_LARGE'
    };
  }

  // Handle custom application errors
  if (err.isOperational) {
    error = {
      message: err.message,
      status: err.statusCode || 500,
      code: err.code || 'APPLICATION_ERROR'
    };
  }

  // Handle BSV-specific errors
  if (err.message && err.message.includes('insufficient funds')) {
    error = {
      message: 'Insufficient funds for transaction',
      status: 400,
      code: 'INSUFFICIENT_FUNDS'
    };
  } else if (err.message && err.message.includes('invalid transaction')) {
    error = {
      message: 'Invalid transaction format',
      status: 400,
      code: 'INVALID_TRANSACTION'
    };
  } else if (err.message && err.message.includes('network error')) {
    error = {
      message: 'Blockchain network error',
      status: 503,
      code: 'NETWORK_ERROR'
    };
  }

  // Don't expose sensitive error details in production
  if (process.env.NODE_ENV === 'production') {
    if (error.status === 500) {
      error.message = 'Internal Server Error';
      delete error.details;
    }
  } else {
    // Include stack trace in development
    error.stack = err.stack;
  }

  // Add request ID for tracking
  error.requestId = req.id || req.headers['x-request-id'];
  error.timestamp = new Date().toISOString();

  res.status(error.status).json({
    error: error.message,
    code: error.code,
    ...(error.details && { details: error.details }),
    ...(error.stack && { stack: error.stack }),
    ...(error.requestId && { requestId: error.requestId }),
    timestamp: error.timestamp
  });
};

// Custom error classes
class AppError extends Error {
  constructor(message, statusCode, code = 'APPLICATION_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

class ValidationError extends AppError {
  constructor(message, details = null) {
    super(message, 400, 'VALIDATION_ERROR');
    this.details = details;
  }
}

class AuthenticationError extends AppError {
  constructor(message = 'Authentication failed') {
    super(message, 401, 'AUTHENTICATION_ERROR');
  }
}

class AuthorizationError extends AppError {
  constructor(message = 'Access denied') {
    super(message, 403, 'AUTHORIZATION_ERROR');
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404, 'NOT_FOUND');
  }
}

class ConflictError extends AppError {
  constructor(message = 'Resource conflict') {
    super(message, 409, 'CONFLICT');
  }
}

class RateLimitError extends AppError {
  constructor(message = 'Rate limit exceeded') {
    super(message, 429, 'RATE_LIMIT_EXCEEDED');
  }
}

class BSVError extends AppError {
  constructor(message, code = 'BSV_ERROR') {
    super(message, 400, code);
  }
}

class NetworkError extends AppError {
  constructor(message = 'Network error') {
    super(message, 503, 'NETWORK_ERROR');
  }
}

// Async error wrapper
const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

module.exports = {
  errorHandler,
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  RateLimitError,
  BSVError,
  NetworkError,
  asyncHandler
};
