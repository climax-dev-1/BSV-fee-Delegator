const jwt = require('jsonwebtoken');
const { utils: redisUtils } = require('../config/redis');
const logger = require('../utils/logger');

class SocketHandler {
  constructor() {
    this.connectedClients = new Map();
    this.userSockets = new Map(); // userId -> Set of socket IDs
    this.heartbeatInterval = parseInt(process.env.WS_HEARTBEAT_INTERVAL) || 30000;
    this.maxConnections = parseInt(process.env.WS_MAX_CONNECTIONS) || 1000;
  }

  // Setup WebSocket handlers
  setupWebSocket(io) {
    this.io = io;

    // Authentication middleware
    io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.split(' ')[1];
        
        if (!token) {
          return next(new Error('Authentication token required'));
        }

        // Verify JWT token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        
        // Check if token is blacklisted
        const isBlacklisted = await redisUtils.exists(`blacklist:${token}`);
        if (isBlacklisted) {
          return next(new Error('Token has been revoked'));
        }

        // Check if user session exists
        const userSession = await redisUtils.get(`session:${decoded.userId}`);
        if (!userSession) {
          return next(new Error('Session expired'));
        }

        // Attach user info to socket
        socket.userId = decoded.userId;
        socket.userEmail = decoded.email;
        socket.userRole = decoded.role;

        next();
      } catch (error) {
        logger.logError(error, { action: 'websocket_auth' });
        next(new Error('Authentication failed'));
      }
    });

    // Connection handler
    io.on('connection', (socket) => {
      this.handleConnection(socket);
    });

    // Start heartbeat interval
    this.startHeartbeat();

    logger.info('WebSocket server initialized');
  }

  // Handle new connection
  handleConnection(socket) {
    const userId = socket.userId;
    const socketId = socket.id;

    // Check connection limit
    if (this.connectedClients.size >= this.maxConnections) {
      socket.emit('error', { message: 'Maximum connections reached' });
      socket.disconnect();
      return;
    }

    // Store connection
    this.connectedClients.set(socketId, {
      socket,
      userId,
      connectedAt: new Date(),
      lastPing: new Date()
    });

    // Track user sockets
    if (!this.userSockets.has(userId)) {
      this.userSockets.set(userId, new Set());
    }
    this.userSockets.get(userId).add(socketId);

    // Join user-specific room
    socket.join(`user:${userId}`);

    logger.logWebSocket(socketId, 'connection_established', {
      userId,
      totalConnections: this.connectedClients.size
    });

    // Send welcome message
    socket.emit('connected', {
      message: 'Connected to BSV Fee Delegator Platform',
      timestamp: new Date().toISOString(),
      userId
    });

    // Setup event handlers
    this.setupEventHandlers(socket);
  }

  // Setup event handlers for socket
  setupEventHandlers(socket) {
    const userId = socket.userId;
    const socketId = socket.id;

    // Ping/Pong for heartbeat
    socket.on('ping', () => {
      const client = this.connectedClients.get(socketId);
      if (client) {
        client.lastPing = new Date();
      }
      socket.emit('pong', { timestamp: new Date().toISOString() });
    });

    // Subscribe to wallet updates
    socket.on('subscribe:wallet', (data) => {
      try {
        const { walletId } = data;
        if (walletId) {
          socket.join(`wallet:${walletId}`);
          socket.emit('subscribed', { 
            type: 'wallet', 
            walletId,
            message: 'Subscribed to wallet updates'
          });
          
          logger.logWebSocket(socketId, 'wallet_subscription', { userId, walletId });
        }
      } catch (error) {
        logger.logError(error, { action: 'subscribe_wallet', socketId, userId });
        socket.emit('error', { message: 'Failed to subscribe to wallet updates' });
      }
    });

    // Unsubscribe from wallet updates
    socket.on('unsubscribe:wallet', (data) => {
      try {
        const { walletId } = data;
        if (walletId) {
          socket.leave(`wallet:${walletId}`);
          socket.emit('unsubscribed', { 
            type: 'wallet', 
            walletId,
            message: 'Unsubscribed from wallet updates'
          });
          
          logger.logWebSocket(socketId, 'wallet_unsubscription', { userId, walletId });
        }
      } catch (error) {
        logger.logError(error, { action: 'unsubscribe_wallet', socketId, userId });
        socket.emit('error', { message: 'Failed to unsubscribe from wallet updates' });
      }
    });

    // Subscribe to transaction updates
    socket.on('subscribe:transaction', (data) => {
      try {
        const { txid } = data;
        if (txid) {
          socket.join(`tx:${txid}`);
          socket.emit('subscribed', { 
            type: 'transaction', 
            txid,
            message: 'Subscribed to transaction updates'
          });
          
          logger.logWebSocket(socketId, 'transaction_subscription', { userId, txid });
        }
      } catch (error) {
        logger.logError(error, { action: 'subscribe_transaction', socketId, userId });
        socket.emit('error', { message: 'Failed to subscribe to transaction updates' });
      }
    });

    // Subscribe to fee delegation updates
    socket.on('subscribe:fee_delegation', (data) => {
      try {
        const { requestId } = data;
        if (requestId) {
          socket.join(`fee_delegation:${requestId}`);
          socket.emit('subscribed', { 
            type: 'fee_delegation', 
            requestId,
            message: 'Subscribed to fee delegation updates'
          });
          
          logger.logWebSocket(socketId, 'fee_delegation_subscription', { userId, requestId });
        }
      } catch (error) {
        logger.logError(error, { action: 'subscribe_fee_delegation', socketId, userId });
        socket.emit('error', { message: 'Failed to subscribe to fee delegation updates' });
      }
    });

    // Subscribe to fanout updates
    socket.on('subscribe:fanout', (data) => {
      try {
        const { requestId } = data;
        if (requestId) {
          socket.join(`fanout:${requestId}`);
          socket.emit('subscribed', { 
            type: 'fanout', 
            requestId,
            message: 'Subscribed to fanout updates'
          });
          
          logger.logWebSocket(socketId, 'fanout_subscription', { userId, requestId });
        }
      } catch (error) {
        logger.logError(error, { action: 'subscribe_fanout', socketId, userId });
        socket.emit('error', { message: 'Failed to subscribe to fanout updates' });
      }
    });

    // Get connection status
    socket.on('status', () => {
      socket.emit('status', {
        connected: true,
        userId,
        connectedAt: this.connectedClients.get(socketId)?.connectedAt,
        totalConnections: this.connectedClients.size
      });
    });

    // Handle disconnection
    socket.on('disconnect', (reason) => {
      this.handleDisconnection(socket, reason);
    });

    // Handle errors
    socket.on('error', (error) => {
      logger.logError(error, { action: 'websocket_error', socketId, userId });
    });
  }

  // Handle disconnection
  handleDisconnection(socket, reason) {
    const userId = socket.userId;
    const socketId = socket.id;

    // Remove from connected clients
    this.connectedClients.delete(socketId);

    // Remove from user sockets
    if (this.userSockets.has(userId)) {
      this.userSockets.get(userId).delete(socketId);
      if (this.userSockets.get(userId).size === 0) {
        this.userSockets.delete(userId);
      }
    }

    logger.logWebSocket(socketId, 'connection_closed', {
      userId,
      reason,
      totalConnections: this.connectedClients.size
    });
  }

  // Start heartbeat to check connection health
  startHeartbeat() {
    setInterval(() => {
      const now = new Date();
      const timeout = 60000; // 1 minute timeout

      for (const [socketId, client] of this.connectedClients.entries()) {
        if (now - client.lastPing > timeout) {
          logger.logWebSocket(socketId, 'connection_timeout', {
            userId: client.userId,
            lastPing: client.lastPing
          });
          
          client.socket.disconnect();
          this.connectedClients.delete(socketId);
        }
      }
    }, this.heartbeatInterval);
  }

  // Broadcast to user
  broadcastToUser(userId, event, data) {
    try {
      if (this.io) {
        this.io.to(`user:${userId}`).emit(event, {
          ...data,
          timestamp: new Date().toISOString()
        });

        logger.logWebSocket('broadcast', 'user_broadcast', {
          userId,
          event,
          dataKeys: Object.keys(data)
        });
      }
    } catch (error) {
      logger.logError(error, { action: 'broadcastToUser', userId, event });
    }
  }

  // Broadcast to wallet subscribers
  broadcastToWallet(walletId, event, data) {
    try {
      if (this.io) {
        this.io.to(`wallet:${walletId}`).emit(event, {
          ...data,
          walletId,
          timestamp: new Date().toISOString()
        });

        logger.logWebSocket('broadcast', 'wallet_broadcast', {
          walletId,
          event,
          dataKeys: Object.keys(data)
        });
      }
    } catch (error) {
      logger.logError(error, { action: 'broadcastToWallet', walletId, event });
    }
  }

  // Broadcast transaction update
  broadcastTransactionUpdate(txid, data) {
    try {
      if (this.io) {
        this.io.to(`tx:${txid}`).emit('transaction:update', {
          ...data,
          txid,
          timestamp: new Date().toISOString()
        });

        logger.logWebSocket('broadcast', 'transaction_broadcast', {
          txid,
          dataKeys: Object.keys(data)
        });
      }
    } catch (error) {
      logger.logError(error, { action: 'broadcastTransactionUpdate', txid });
    }
  }

  // Broadcast fee delegation update
  broadcastFeeDelegationUpdate(requestId, data) {
    try {
      if (this.io) {
        this.io.to(`fee_delegation:${requestId}`).emit('fee_delegation:update', {
          ...data,
          requestId,
          timestamp: new Date().toISOString()
        });

        logger.logWebSocket('broadcast', 'fee_delegation_broadcast', {
          requestId,
          dataKeys: Object.keys(data)
        });
      }
    } catch (error) {
      logger.logError(error, { action: 'broadcastFeeDelegationUpdate', requestId });
    }
  }

  // Broadcast fanout update
  broadcastFanoutUpdate(requestId, data) {
    try {
      if (this.io) {
        this.io.to(`fanout:${requestId}`).emit('fanout:update', {
          ...data,
          requestId,
          timestamp: new Date().toISOString()
        });

        logger.logWebSocket('broadcast', 'fanout_broadcast', {
          requestId,
          dataKeys: Object.keys(data)
        });
      }
    } catch (error) {
      logger.logError(error, { action: 'broadcastFanoutUpdate', requestId });
    }
  }

  // Broadcast balance update
  broadcastBalanceUpdate(walletId, balanceData) {
    this.broadcastToWallet(walletId, 'wallet:balance_update', {
      balance: balanceData.balance,
      unconfirmedBalance: balanceData.unconfirmedBalance,
      change: balanceData.change || 0
    });
  }

  // Broadcast new transaction
  broadcastNewTransaction(walletId, txData) {
    this.broadcastToWallet(walletId, 'wallet:new_transaction', {
      txid: txData.txid,
      amount: txData.amount,
      type: txData.type, // 'incoming' or 'outgoing'
      confirmations: txData.confirmations || 0,
      addresses: txData.addresses || []
    });
  }

  // Get connection statistics
  getStats() {
    const userCount = this.userSockets.size;
    const totalConnections = this.connectedClients.size;
    const averageConnectionsPerUser = userCount > 0 ? totalConnections / userCount : 0;

    return {
      totalConnections,
      uniqueUsers: userCount,
      averageConnectionsPerUser: Math.round(averageConnectionsPerUser * 100) / 100,
      maxConnections: this.maxConnections,
      uptime: process.uptime()
    };
  }

  // Disconnect user
  disconnectUser(userId, reason = 'Server disconnect') {
    try {
      if (this.userSockets.has(userId)) {
        const socketIds = Array.from(this.userSockets.get(userId));
        
        for (const socketId of socketIds) {
          const client = this.connectedClients.get(socketId);
          if (client) {
            client.socket.emit('force_disconnect', { reason });
            client.socket.disconnect();
          }
        }

        logger.logWebSocket('admin', 'user_disconnected', {
          userId,
          reason,
          socketCount: socketIds.length
        });
      }
    } catch (error) {
      logger.logError(error, { action: 'disconnectUser', userId });
    }
  }

  // Broadcast system message
  broadcastSystemMessage(message, level = 'info') {
    try {
      if (this.io) {
        this.io.emit('system:message', {
          message,
          level,
          timestamp: new Date().toISOString()
        });

        logger.logWebSocket('broadcast', 'system_message', {
          message,
          level,
          totalRecipients: this.connectedClients.size
        });
      }
    } catch (error) {
      logger.logError(error, { action: 'broadcastSystemMessage' });
    }
  }
}

const socketHandler = new SocketHandler();

// Export setup function and handler instance
module.exports = {
  setupWebSocket: (io) => socketHandler.setupWebSocket(io),
  socketHandler
};
