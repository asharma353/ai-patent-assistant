import { createClient } from 'redis';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Redis Service - Centralized Redis connection management
 * Handles connection pooling, reconnection, and graceful shutdown
 */
class RedisService {
  constructor() {
    this.client = null;
    this.isConnected = false;
    this.isConnecting = false;
  }

  /**
   * Initialize Redis connection
   * @returns {Promise<void>}
   */
  async connect() {
    if (this.isConnected) {
      console.log('Redis already connected');
      return;
    }

    if (this.isConnecting) {
      console.log('Redis connection in progress...');
      return;
    }

    try {
      this.isConnecting = true;

      const config = {
        socket: {
          host: process.env.REDIS_HOST || 'localhost',
          port: parseInt(process.env.REDIS_PORT || '6379'),
          connectTimeout: parseInt(process.env.REDIS_CONNECT_TIMEOUT || '10000'),
        },
      };

      // Add password if provided
      if (process.env.REDIS_PASSWORD) {
        config.password = process.env.REDIS_PASSWORD;
      }

      // Add TLS if enabled
      if (process.env.REDIS_TLS === 'true') {
        config.socket.tls = true;
      }

      // Add database selection
      if (process.env.REDIS_DB) {
        config.database = parseInt(process.env.REDIS_DB);
      }

      this.client = createClient(config);

      // Error handler
      this.client.on('error', (err) => {
        console.error('Redis Client Error:', err);
        this.isConnected = false;
      });

      // Connection success handler
      this.client.on('connect', () => {
        console.log('Redis client connecting...');
      });

      this.client.on('ready', () => {
        console.log('✅ Redis client ready');
        this.isConnected = true;
        this.isConnecting = false;
      });

      // Reconnection handler
      this.client.on('reconnecting', () => {
        console.log('Redis client reconnecting...');
        this.isConnected = false;
      });

      // Disconnection handler
      this.client.on('end', () => {
        console.log('Redis client disconnected');
        this.isConnected = false;
      });

      // Connect to Redis
      await this.client.connect();
      
    } catch (error) {
      console.error('❌ Failed to connect to Redis:', error.message);
      this.isConnected = false;
      this.isConnecting = false;
      
      // Don't throw - allow app to continue without Redis
      console.warn('⚠️  Application will continue without Redis caching');
    }
  }

  /**
   * Get Redis client instance
   * @returns {Object|null} Redis client or null if not connected
   */
  getClient() {
    return this.client;
  }

  /**
   * Check if Redis is connected and healthy
   * @returns {Promise<boolean>}
   */
  async healthCheck() {
    if (!this.isConnected || !this.client) {
      return false;
    }

    try {
      await this.client.ping();
      return true;
    } catch (error) {
      console.error('Redis health check failed:', error);
      return false;
    }
  }

  /**
   * Gracefully disconnect from Redis
   * @returns {Promise<void>}
   */
  async disconnect() {
    if (!this.client) {
      return; // Already disconnected
    }

    // Mark as disconnected immediately to prevent double-close
    const wasConnected = this.isConnected;
    this.isConnected = false;

    if (!wasConnected) {
      this.client = null;
      return; // Already disconnected
    }

    try {
      // Check if client has isOpen property and is open
      const isOpen = typeof this.client.isOpen !== 'undefined' ? this.client.isOpen : true;
      
      if (isOpen) {
        await this.client.quit();
        console.log('Redis connection closed gracefully');
      }
    } catch (error) {
      // Silently ignore "already closed" errors
      if (error.name === 'ClientClosedError' || 
          error.message?.includes('client is closed') ||
          error.message?.includes('already closed')) {
        // Expected error on double shutdown, ignore
        return;
      }
      console.error('Error closing Redis connection:', error.message);
    } finally {
      this.client = null;
    }
  }

  /**
   * Safe wrapper for Redis operations
   * Returns null on error instead of throwing
   * @param {Function} operation - Redis operation to execute
   * @returns {Promise<any>}
   */
  async safeExecute(operation) {
    if (!this.isConnected || !this.client) {
      console.warn('Redis not connected - operation skipped');
      return null;
    }

    try {
      return await operation(this.client);
    } catch (error) {
      console.error('Redis operation error:', error.message);
      return null;
    }
  }

  /**
   * Set a key with optional TTL
   * @param {string} key - Redis key
   * @param {string} value - Value to store
   * @param {number} ttl - Time to live in seconds (optional)
   * @returns {Promise<boolean>} Success status
   */
  async set(key, value, ttl = null) {
    return this.safeExecute(async (client) => {
      if (ttl) {
        await client.setEx(key, ttl, value);
      } else {
        await client.set(key, value);
      }
      return true;
    });
  }

  /**
   * Get a key value
   * @param {string} key - Redis key
   * @returns {Promise<string|null>}
   */
  async get(key) {
    return this.safeExecute(async (client) => {
      return await client.get(key);
    });
  }

  /**
   * Delete one or more keys
   * @param {string|string[]} keys - Key(s) to delete
   * @returns {Promise<number|null>} Number of keys deleted
   */
  async del(keys) {
    return this.safeExecute(async (client) => {
      return await client.del(keys);
    });
  }

  /**
   * Check if key exists
   * @param {string} key - Redis key
   * @returns {Promise<boolean>}
   */
  async exists(key) {
    return this.safeExecute(async (client) => {
      const result = await client.exists(key);
      return result === 1;
    });
  }

  /**
   * Set expiration on a key
   * @param {string} key - Redis key
   * @param {number} seconds - TTL in seconds
   * @returns {Promise<boolean>}
   */
  async expire(key, seconds) {
    return this.safeExecute(async (client) => {
      return await client.expire(key, seconds);
    });
  }

  /**
   * Get all keys matching a pattern
   * @param {string} pattern - Key pattern (e.g., "session:*")
   * @returns {Promise<string[]>}
   */
  async keys(pattern) {
    return this.safeExecute(async (client) => {
      return await client.keys(pattern);
    }) || [];
  }

  /**
   * Set hash field
   * @param {string} key - Hash key
   * @param {string} field - Field name
   * @param {string} value - Field value
   * @returns {Promise<boolean>}
   */
  async hSet(key, field, value) {
    return this.safeExecute(async (client) => {
      await client.hSet(key, field, value);
      return true;
    });
  }

  /**
   * Get hash field
   * @param {string} key - Hash key
   * @param {string} field - Field name
   * @returns {Promise<string|null>}
   */
  async hGet(key, field) {
    return this.safeExecute(async (client) => {
      return await client.hGet(key, field);
    });
  }

  /**
   * Get all hash fields
   * @param {string} key - Hash key
   * @returns {Promise<Object>}
   */
  async hGetAll(key) {
    return this.safeExecute(async (client) => {
      return await client.hGetAll(key);
    }) || {};
  }

  /**
   * Set multiple hash fields
   * @param {string} key - Hash key
   * @param {Object} data - Object with field-value pairs
   * @returns {Promise<boolean>}
   */
  async hSetMultiple(key, data) {
    return this.safeExecute(async (client) => {
      await client.hSet(key, data);
      return true;
    });
  }

  /**
   * Push to list (right side)
   * @param {string} key - List key
   * @param {string|string[]} values - Value(s) to push
   * @returns {Promise<number|null>} Length of list after push
   */
  async rPush(key, values) {
    return this.safeExecute(async (client) => {
      return await client.rPush(key, values);
    });
  }

  /**
   * Get list range
   * @param {string} key - List key
   * @param {number} start - Start index
   * @param {number} stop - Stop index (-1 for end)
   * @returns {Promise<string[]>}
   */
  async lRange(key, start, stop) {
    return this.safeExecute(async (client) => {
      return await client.lRange(key, start, stop);
    }) || [];
  }

  /**
   * Add to set
   * @param {string} key - Set key
   * @param {string|string[]} members - Member(s) to add
   * @returns {Promise<number|null>} Number of members added
   */
  async sAdd(key, members) {
    return this.safeExecute(async (client) => {
      return await client.sAdd(key, members);
    });
  }

  /**
   * Get all set members
   * @param {string} key - Set key
   * @returns {Promise<string[]>}
   */
  async sMembers(key) {
    return this.safeExecute(async (client) => {
      return await client.sMembers(key);
    }) || [];
  }

  /**
   * Increment counter
   * @param {string} key - Counter key
   * @returns {Promise<number|null>} New value
   */
  async incr(key) {
    return this.safeExecute(async (client) => {
      return await client.incr(key);
    });
  }

  /**
   * Get TTL of a key
   * @param {string} key - Redis key
   * @returns {Promise<number>} TTL in seconds (-1 if no expiry, -2 if not exists)
   */
  async ttl(key) {
    return this.safeExecute(async (client) => {
      return await client.ttl(key);
    });
  }
}

// Export singleton instance
export const redisService = new RedisService();

// Named exports for convenience
export const connectRedis = () => redisService.connect();
export const disconnectRedis = () => redisService.disconnect();
export const getRedisClient = () => redisService.getClient();
