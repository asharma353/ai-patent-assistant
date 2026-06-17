import crypto from 'crypto';
import { redisService } from './redisService.js';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Cache Service - High-level caching abstraction over Redis
 * Handles cache key generation, serialization, and TTL management
 */
class CacheService {
  constructor() {
    // Default TTLs (in seconds)
    this.TTL = {
      CHAT: parseInt(process.env.CACHE_TTL_CHAT || '21600'), // 6 hours
      SUGGESTIONS: parseInt(process.env.CACHE_TTL_SUGGESTIONS || '86400'), // 24 hours
      SECTIONS: parseInt(process.env.CACHE_TTL_SECTIONS || '43200'), // 12 hours
      SEARCH: parseInt(process.env.CACHE_TTL_SEARCH || '3600'), // 1 hour
    };
  }

  /**
   * Generate cache key from prefix and data
   * Uses SHA256 hash to create deterministic keys
   * @param {string} prefix - Cache key prefix (e.g., 'claude:chat')
   * @param {...any} data - Data to hash
   * @returns {string} Cache key
   */
  generateCacheKey(prefix, ...data) {
    // Convert all data to stable JSON string
    const dataString = data
      .map(item => {
        if (typeof item === 'object') {
          // Sort object keys for consistent hashing
          return JSON.stringify(item, Object.keys(item).sort());
        }
        return String(item);
      })
      .join('|');

    // Create hash
    const hash = crypto
      .createHash('sha256')
      .update(dataString)
      .digest('hex')
      .substring(0, 16); // Use first 16 chars for shorter keys

    return `cache:${prefix}:${hash}`;
  }

  /**
   * Get cached data
   * @param {string} key - Cache key
   * @returns {Promise<any|null>} Cached data or null
   */
  async get(key) {
    try {
      const cached = await redisService.get(key);
      if (!cached) {
        return null;
      }

      // Parse JSON
      try {
        return JSON.parse(cached);
      } catch (parseError) {
        // Return raw string if not JSON
        return cached;
      }
    } catch (error) {
      console.error(`Cache get error for key ${key}:`, error.message);
      return null;
    }
  }

  /**
   * Set cached data with TTL
   * @param {string} key - Cache key
   * @param {any} data - Data to cache
   * @param {number} ttl - Time to live in seconds (optional)
   * @returns {Promise<boolean>} Success status
   */
  async set(key, data, ttl = null) {
    try {
      // Serialize data
      const serialized = typeof data === 'string' ? data : JSON.stringify(data);

      // Set in Redis with TTL
      return await redisService.set(key, serialized, ttl);
    } catch (error) {
      console.error(`Cache set error for key ${key}:`, error.message);
      return false;
    }
  }

  /**
   * Delete cached data
   * @param {string} key - Cache key
   * @returns {Promise<boolean>} Success status
   */
  async delete(key) {
    try {
      const result = await redisService.del(key);
      return result > 0;
    } catch (error) {
      console.error(`Cache delete error for key ${key}:`, error.message);
      return false;
    }
  }

  /**
   * Check if cache key exists
   * @param {string} key - Cache key
   * @returns {Promise<boolean>}
   */
  async exists(key) {
    try {
      return await redisService.exists(key);
    } catch (error) {
      console.error(`Cache exists check error for key ${key}:`, error.message);
      return false;
    }
  }

  /**
   * Invalidate cache by pattern
   * @param {string} pattern - Key pattern (e.g., 'cache:claude:*')
   * @returns {Promise<number>} Number of keys deleted
   */
  async invalidatePattern(pattern) {
    try {
      const keys = await redisService.keys(pattern);
      if (keys.length === 0) {
        return 0;
      }
      
      const result = await redisService.del(keys);
      console.log(`Invalidated ${result} cache keys matching pattern: ${pattern}`);
      return result;
    } catch (error) {
      console.error(`Cache invalidation error for pattern ${pattern}:`, error.message);
      return 0;
    }
  }

  /**
   * Cache wrapper for async functions
   * Automatically handles cache get/set with function execution
   * @param {string} cacheKey - Cache key
   * @param {Function} fn - Async function to execute if cache miss
   * @param {number} ttl - TTL in seconds
   * @param {boolean} bypassCache - Force cache bypass
   * @returns {Promise<any>}
   */
  async wrap(cacheKey, fn, ttl, bypassCache = false) {
    // Check cache first (unless bypass)
    if (!bypassCache) {
      const cached = await this.get(cacheKey);
      if (cached !== null) {
        console.log(`✅ Cache HIT: ${cacheKey}`);
        return cached;
      }
      console.log(`⚠️  Cache MISS: ${cacheKey}`);
    } else {
      console.log(`🔄 Cache BYPASS: ${cacheKey}`);
    }

    // Execute function
    const result = await fn();

    // Store in cache (fire and forget)
    this.set(cacheKey, result, ttl).catch(err => {
      console.error('Background cache set failed:', err.message);
    });

    return result;
  }

  /**
   * Get cache statistics
   * @returns {Promise<Object>} Cache stats
   */
  async getStats() {
    try {
      const patterns = [
        'cache:claude:chat:*',
        'cache:claude:suggestions:*',
        'cache:claude:sections:*',
      ];

      const stats = {};
      for (const pattern of patterns) {
        const keys = await redisService.keys(pattern);
        const type = pattern.split(':')[2];
        stats[type] = keys.length;
      }

      return stats;
    } catch (error) {
      console.error('Error getting cache stats:', error);
      return {};
    }
  }

  /**
   * Clear all cache
   * @returns {Promise<number>} Number of keys deleted
   */
  async clearAll() {
    return this.invalidatePattern('cache:*');
  }

  /**
   * Get TTL for a cached key
   * @param {string} key - Cache key
   * @returns {Promise<number>} TTL in seconds
   */
  async getTTL(key) {
    try {
      return await redisService.ttl(key);
    } catch (error) {
      console.error(`Error getting TTL for key ${key}:`, error);
      return -1;
    }
  }
}

// Export singleton instance
export const cacheService = new CacheService();
