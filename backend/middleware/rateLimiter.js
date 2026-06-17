import { redisService } from '../services/redisService.js';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Rate Limiter Middleware
 * Implements sliding window counter using Redis
 */

/**
 * Create rate limiter middleware
 * @param {Object} options - Rate limiter options
 * @param {number} options.limit - Max requests per window
 * @param {number} options.window - Time window in seconds
 * @param {string} options.keyPrefix - Redis key prefix
 * @param {Function} options.keyGenerator - Custom key generator
 * @returns {Function} Express middleware
 */
export function rateLimiter(options = {}) {
  const {
    limit = 30,
    window = 60,
    keyPrefix = 'ratelimit',
    keyGenerator = (req) => req.ip || 'unknown',
  } = options;

  return async (req, res, next) => {
    try {
      // Generate rate limit key
      const identifier = keyGenerator(req);
      const key = `${keyPrefix}:${req.path}:${identifier}`;

      // Check if Redis is available
      const isHealthy = await redisService.healthCheck();
      if (!isHealthy) {
        // If Redis is down, allow request but log warning
        console.warn('⚠️  Rate limiter: Redis unavailable, allowing request');
        return next();
      }

      // Get current count
      const currentCount = await redisService.get(key);
      const count = currentCount ? parseInt(currentCount) : 0;

      // Check if limit exceeded
      if (count >= limit) {
        const ttl = await redisService.ttl(key);
        
        res.setHeader('X-RateLimit-Limit', limit);
        res.setHeader('X-RateLimit-Remaining', 0);
        res.setHeader('X-RateLimit-Reset', Date.now() + (ttl * 1000));
        res.setHeader('Retry-After', ttl);

        return res.status(429).json({
          error: 'Too Many Requests',
          message: `Rate limit exceeded. Maximum ${limit} requests per ${window} seconds.`,
          retryAfter: ttl,
        });
      }

      // Increment counter
      if (count === 0) {
        // First request in window - set with expiry
        await redisService.set(key, '1', window);
      } else {
        // Increment existing counter
        await redisService.incr(key);
      }

      // Set rate limit headers
      const remaining = Math.max(0, limit - count - 1);
      res.setHeader('X-RateLimit-Limit', limit);
      res.setHeader('X-RateLimit-Remaining', remaining);

      next();
    } catch (error) {
      console.error('Rate limiter error:', error);
      // On error, allow request to proceed
      next();
    }
  };
}

/**
 * Create rate limiter for specific endpoint configurations
 */
export const endpointRateLimits = {
  // Chat endpoints - frequent but lightweight
  chat: rateLimiter({
    limit: parseInt(process.env.RATE_LIMIT_CHAT || '30'),
    window: 60,
    keyPrefix: 'ratelimit:chat',
  }),

  // Overlap analysis - expensive AI operations
  overlap: rateLimiter({
    limit: parseInt(process.env.RATE_LIMIT_OVERLAP || '10'),
    window: 60,
    keyPrefix: 'ratelimit:overlap',
  }),

  // Patent search - expensive external API
  search: rateLimiter({
    limit: parseInt(process.env.RATE_LIMIT_SEARCH || '5'),
    window: 60,
    keyPrefix: 'ratelimit:search',
  }),

  // Suggestions - expensive Claude API
  suggestions: rateLimiter({
    limit: 15,
    window: 60,
    keyPrefix: 'ratelimit:suggestions',
  }),
};

/**
 * Session-based rate limiter
 * Uses sessionId instead of IP address
 */
export function sessionRateLimiter(options = {}) {
  return rateLimiter({
    ...options,
    keyGenerator: (req) => {
      return req.params.sessionId || req.body.sessionId || req.ip || 'unknown';
    },
  });
}

/**
 * Global rate limiter for all API endpoints
 */
export const globalRateLimiter = rateLimiter({
  limit: 100,
  window: 60,
  keyPrefix: 'ratelimit:global',
});

/**
 * Check rate limit without incrementing
 * Useful for displaying remaining quota to users
 * @param {string} key - Rate limit key
 * @param {number} limit - Max requests
 * @returns {Promise<Object>} Rate limit info
 */
export async function checkRateLimit(key, limit) {
  try {
    const count = await redisService.get(key);
    const current = count ? parseInt(count) : 0;
    const ttl = await redisService.ttl(key);

    return {
      limit,
      current,
      remaining: Math.max(0, limit - current),
      resetIn: ttl > 0 ? ttl : 0,
    };
  } catch (error) {
    console.error('Check rate limit error:', error);
    return {
      limit,
      current: 0,
      remaining: limit,
      resetIn: 0,
    };
  }
}

/**
 * Reset rate limit for a specific key
 * @param {string} key - Rate limit key
 * @returns {Promise<boolean>}
 */
export async function resetRateLimit(key) {
  try {
    await redisService.del(key);
    return true;
  } catch (error) {
    console.error('Reset rate limit error:', error);
    return false;
  }
}
