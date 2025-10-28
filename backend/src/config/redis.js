const redis = require('redis');
const logger = require('../utils/logger');

const redisConfig = {
  url: process.env.REDIS_URL || 'redis://localhost:6379',
  password: process.env.REDIS_PASSWORD || undefined,
  retryDelayOnFailover: 100,
  enableReadyCheck: false,
  maxRetriesPerRequest: 3,
  lazyConnect: true,
  keepAlive: 30000,
  connectTimeout: 10000,
  commandTimeout: 5000,
  retryDelayOnClusterDown: 300,
  retryDelayOnFailover: 100,
  maxRetriesPerRequest: 3
};

const client = redis.createClient(redisConfig);

client.on('connect', () => {
  logger.info('Redis client connected');
});

client.on('ready', () => {
  logger.info('Redis client ready');
});

client.on('error', (err) => {
  logger.error('Redis client error:', err);
});

client.on('end', () => {
  logger.info('Redis client disconnected');
});

client.on('reconnecting', () => {
  logger.info('Redis client reconnecting');
});

// Connect to Redis with graceful error handling
let isConnected = false;

const connectRedis = async () => {
  try {
    if (!isConnected) {
      await client.connect();
      isConnected = true;
    }
  } catch (error) {
    logger.error('Failed to connect to Redis:', error);
    isConnected = false;
    // Don't throw error to prevent server startup failure
  }
};

// Try to connect, but don't block server startup
connectRedis();

// Redis utility functions
const redisUtils = {
  // Set key with expiration
  async setex(key, seconds, value) {
    try {
      if (!isConnected) {
        await connectRedis();
      }
      return await client.setEx(key, seconds, JSON.stringify(value));
    } catch (error) {
      logger.error('Redis SETEX error:', error);
      return null; // Return null instead of throwing to prevent crashes
    }
  },

  // Get key
  async get(key) {
    try {
      if (!isConnected) {
        await connectRedis();
      }
      const value = await client.get(key);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      logger.error('Redis GET error:', error);
      return null; // Return null instead of throwing to prevent crashes
    }
  },

  // Set key
  async set(key, value, options = {}) {
    try {
      const stringValue = JSON.stringify(value);
      if (options.EX) {
        return await client.setEx(key, options.EX, stringValue);
      }
      return await client.set(key, stringValue);
    } catch (error) {
      logger.error('Redis SET error:', error);
      throw error;
    }
  },

  // Delete key
  async del(key) {
    try {
      return await client.del(key);
    } catch (error) {
      logger.error('Redis DEL error:', error);
      throw error;
    }
  },

  // Check if key exists
  async exists(key) {
    try {
      return await client.exists(key);
    } catch (error) {
      logger.error('Redis EXISTS error:', error);
      throw error;
    }
  },

  // Set expiration
  async expire(key, seconds) {
    try {
      return await client.expire(key, seconds);
    } catch (error) {
      logger.error('Redis EXPIRE error:', error);
      throw error;
    }
  },

  // Get TTL
  async ttl(key) {
    try {
      return await client.ttl(key);
    } catch (error) {
      logger.error('Redis TTL error:', error);
      throw error;
    }
  },

  // Hash operations
  async hset(key, field, value) {
    try {
      return await client.hSet(key, field, JSON.stringify(value));
    } catch (error) {
      logger.error('Redis HSET error:', error);
      throw error;
    }
  },

  async hget(key, field) {
    try {
      const value = await client.hGet(key, field);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      logger.error('Redis HGET error:', error);
      throw error;
    }
  },

  async hgetall(key) {
    try {
      const hash = await client.hGetAll(key);
      const result = {};
      for (const [field, value] of Object.entries(hash)) {
        result[field] = JSON.parse(value);
      }
      return result;
    } catch (error) {
      logger.error('Redis HGETALL error:', error);
      throw error;
    }
  },

  async hmset(key, data) {
    try {
      const fields = {};
      for (const [field, value] of Object.entries(data)) {
        fields[field] = JSON.stringify(value);
      }
      return await client.hSet(key, fields);
    } catch (error) {
      logger.error('Redis HMSET error:', error);
      throw error;
    }
  },

  async hdel(key, field) {
    try {
      return await client.hDel(key, field);
    } catch (error) {
      logger.error('Redis HDEL error:', error);
      throw error;
    }
  },

  async hkeys(key) {
    try {
      return await client.hKeys(key);
    } catch (error) {
      logger.error('Redis HKEYS error:', error);
      throw error;
    }
  },

  // List operations
  async lpush(key, value) {
    try {
      return await client.lPush(key, JSON.stringify(value));
    } catch (error) {
      logger.error('Redis LPUSH error:', error);
      throw error;
    }
  },

  async rpush(key, value) {
    try {
      return await client.rPush(key, JSON.stringify(value));
    } catch (error) {
      logger.error('Redis RPUSH error:', error);
      throw error;
    }
  },

  async lpop(key) {
    try {
      const value = await client.lPop(key);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      logger.error('Redis LPOP error:', error);
      throw error;
    }
  },

  async rpop(key) {
    try {
      const value = await client.rPop(key);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      logger.error('Redis RPOP error:', error);
      throw error;
    }
  },

  async lrange(key, start, stop) {
    try {
      const values = await client.lRange(key, start, stop);
      return values.map(value => JSON.parse(value));
    } catch (error) {
      logger.error('Redis LRANGE error:', error);
      throw error;
    }
  },

  // Set operations
  async sadd(key, member) {
    try {
      return await client.sAdd(key, JSON.stringify(member));
    } catch (error) {
      logger.error('Redis SADD error:', error);
      throw error;
    }
  },

  async srem(key, member) {
    try {
      return await client.sRem(key, JSON.stringify(member));
    } catch (error) {
      logger.error('Redis SREM error:', error);
      throw error;
    }
  },

  async smembers(key) {
    try {
      const members = await client.sMembers(key);
      return members.map(member => JSON.parse(member));
    } catch (error) {
      logger.error('Redis SMEMBERS error:', error);
      throw error;
    }
  },

  async sismember(key, member) {
    try {
      return await client.sIsMember(key, JSON.stringify(member));
    } catch (error) {
      logger.error('Redis SISMEMBER error:', error);
      throw error;
    }
  },

  // Sorted set operations
  async zadd(key, score, member) {
    try {
      return await client.zAdd(key, { score, value: member });
    } catch (error) {
      logger.error('Redis ZADD error:', error);
      throw error;
    }
  },

  async zrem(key, member) {
    try {
      return await client.zRem(key, member);
    } catch (error) {
      logger.error('Redis ZREM error:', error);
      throw error;
    }
  },

  async zrangebyscore(key, min, max, ...args) {
    try {
      return await client.zRangeByScore(key, min, max, ...args);
    } catch (error) {
      logger.error('Redis ZRANGEBYSCORE error:', error);
      throw error;
    }
  },

  async zrevrange(key, start, stop) {
    try {
      return await client.zRevRange(key, start, stop);
    } catch (error) {
      logger.error('Redis ZREVRANGE error:', error);
      throw error;
    }
  },

  // Hash length
  async hlen(key) {
    try {
      return await client.hLen(key);
    } catch (error) {
      logger.error('Redis HLEN error:', error);
      throw error;
    }
  },

  // Keys pattern
  async keys(pattern) {
    try {
      return await client.keys(pattern);
    } catch (error) {
      logger.error('Redis KEYS error:', error);
      throw error;
    }
  },

  // Quit connection
  async quit() {
    try {
      if (isConnected) {
        await client.quit();
        isConnected = false;
      }
    } catch (error) {
      logger.error('Redis QUIT error:', error);
      throw error;
    }
  }
};

module.exports = client;
module.exports.utils = redisUtils;
