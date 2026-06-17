import { v4 as uuidv4 } from 'uuid';
import { redisService } from './redisService.js';

const SESSION_TTL = 24 * 60 * 60; // 24 hours in seconds

class SessionManager {
  constructor() {
    // Fallback in-memory storage if Redis unavailable
    this.sessions = new Map();
    this.useRedis = false;
  }

  /**
   * Initialize session manager with Redis check
   */
  async initialize() {
    this.useRedis = await redisService.healthCheck();
    if (this.useRedis) {
      console.log('✅ SessionManager: Using Redis for persistence');
    } else {
      console.warn('⚠️  SessionManager: Using in-memory storage (sessions will not persist)');
    }
  }

  /**
   * Check if Redis is available
   */
  async _checkRedis() {
    if (!this.useRedis) {
      const healthy = await redisService.healthCheck();
      if (healthy) {
        this.useRedis = true;
        console.log('✅ SessionManager: Redis now available');
      }
    }
    return this.useRedis;
  }

  async createSession() {
    const sessionId = uuidv4();
    const session = {
      id: sessionId,
      conversationHistory: [],
      patentData: {
        title: '',
        fieldOfInvention: '',
        background: '',
        summary: '',
        detailedDescription: '',
        claims: [],
        abstract: '',
      },
      completedSections: [],
      createdAt: new Date(),
      lastUpdated: new Date(),
    };

    await this._checkRedis();

    if (this.useRedis) {
      try {
        // Store metadata
        await redisService.hSetMultiple(`session:${sessionId}:meta`, {
          id: sessionId,
          createdAt: session.createdAt.toISOString(),
          lastUpdated: session.lastUpdated.toISOString(),
        });

        // Store patent data
        await redisService.hSetMultiple(`session:${sessionId}:data`, {
          title: '',
          fieldOfInvention: '',
          background: '',
          summary: '',
          detailedDescription: '',
          abstract: '',
          claims: JSON.stringify([]),
        });

        // Set TTL on all session keys
        await redisService.expire(`session:${sessionId}:meta`, SESSION_TTL);
        await redisService.expire(`session:${sessionId}:data`, SESSION_TTL);

        console.log(`✅ Session ${sessionId} created in Redis`);
      } catch (error) {
        console.error('Redis error in createSession, falling back to memory:', error);
        this.sessions.set(sessionId, session);
      }
    } else {
      this.sessions.set(sessionId, session);
    }

    return session;
  }

  async getSession(sessionId) {
    await this._checkRedis();

    if (this.useRedis) {
      try {
        // Get metadata
        const meta = await redisService.hGetAll(`session:${sessionId}:meta`);
        if (!meta || !meta.id) {
          return null;
        }

        // Get patent data
        const data = await redisService.hGetAll(`session:${sessionId}:data`);
        
        // Get conversation history
        const history = await redisService.lRange(`session:${sessionId}:history`, 0, -1);
        
        // Get completed sections
        const completed = await redisService.sMembers(`session:${sessionId}:completed`);
        
        // Get additional data (similarity, overlaps)
        const similarityStr = await redisService.get(`session:${sessionId}:similarity`);
        const overlapsStr = await redisService.get(`session:${sessionId}:overlaps`);

        // Reconstruct session object
        // Note: data might be an empty object if the hash doesn't exist yet
        const session = {
          id: meta.id,
          createdAt: new Date(meta.createdAt),
          lastUpdated: new Date(meta.lastUpdated),
          conversationHistory: history.length > 0 ? history.map(h => JSON.parse(h)) : [],
          patentData: {
            title: data.title || '',
            fieldOfInvention: data.fieldOfInvention || '',
            background: data.background || '',
            summary: data.summary || '',
            detailedDescription: data.detailedDescription || '',
            abstract: data.abstract || '',
            claims: (data.claims && data.claims !== '[]') ? JSON.parse(data.claims) : [],
          },
          completedSections: completed || [],
          similarityResults: similarityStr ? JSON.parse(similarityStr) : null,
          overlapAnalysis: overlapsStr ? JSON.parse(overlapsStr) : null,
        };

        return session;
      } catch (error) {
        console.error('Redis error in getSession:', error);
        return this.sessions.get(sessionId);
      }
    }

    return this.sessions.get(sessionId);
  }

  async updateSession(sessionId, updates) {
    await this._checkRedis();

    if (this.useRedis) {
      try {
        // Update metadata with lastUpdated
        await redisService.hSet(`session:${sessionId}:meta`, 'lastUpdated', new Date().toISOString());
        
        // Refresh TTL
        await redisService.expire(`session:${sessionId}:meta`, SESSION_TTL);
        await redisService.expire(`session:${sessionId}:data`, SESSION_TTL);
        
        // Apply updates to appropriate Redis keys
        if (updates.patentData) {
          const data = {
            ...updates.patentData,
            claims: JSON.stringify(updates.patentData.claims || []),
          };
          await redisService.hSetMultiple(`session:${sessionId}:data`, data);
        }

        if (updates.conversationHistory) {
          // Clear and rebuild history
          await redisService.del(`session:${sessionId}:history`);
          for (const msg of updates.conversationHistory) {
            await redisService.rPush(`session:${sessionId}:history`, JSON.stringify(msg));
          }
        }

        if (updates.completedSections) {
          // Rebuild completed set
          await redisService.del(`session:${sessionId}:completed`);
          if (updates.completedSections.length > 0) {
            await redisService.sAdd(`session:${sessionId}:completed`, updates.completedSections);
          }
        }

        if (updates.hasOwnProperty('similarityResults')) {
          if (updates.similarityResults === null) {
            await redisService.del(`session:${sessionId}:similarity`);
          } else {
            await redisService.set(
              `session:${sessionId}:similarity`,
              JSON.stringify(updates.similarityResults),
              SESSION_TTL
            );
          }
        }

        if (updates.hasOwnProperty('overlapAnalysis')) {
          if (updates.overlapAnalysis === null) {
            await redisService.del(`session:${sessionId}:overlaps`);
          } else {
            await redisService.set(
              `session:${sessionId}:overlaps`,
              JSON.stringify(updates.overlapAnalysis),
              SESSION_TTL
            );
          }
        }

        return await this.getSession(sessionId);
      } catch (error) {
        console.error('Redis error in updateSession:', error);
        // Fallback to memory
        const session = this.sessions.get(sessionId);
        if (!session) {
          throw new Error('Session not found');
        }
        const updatedSession = { ...session, ...updates, lastUpdated: new Date() };
        this.sessions.set(sessionId, updatedSession);
        return updatedSession;
      }
    }

    // In-memory fallback
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error('Session not found');
    }
    const updatedSession = { ...session, ...updates, lastUpdated: new Date() };
    this.sessions.set(sessionId, updatedSession);
    return updatedSession;
  }

  async updateConversationHistory(sessionId, history) {
    return await this.updateSession(sessionId, {
      conversationHistory: history,
    });
  }

  async updatePatentData(sessionId, patentData) {
    const session = await this.getSession(sessionId);
    return await this.updateSession(sessionId, {
      patentData: {
        ...session.patentData,
        ...patentData,
      },
    });
  }

  async markSectionComplete(sessionId, sectionName) {
    const session = await this.getSession(sessionId);
    if (!session.completedSections.includes(sectionName)) {
      return await this.updateSession(sessionId, {
        completedSections: [...session.completedSections, sectionName],
      });
    }
    return session;
  }

  async deleteSession(sessionId) {
    await this._checkRedis();

    if (this.useRedis) {
      try {
        // Delete all session keys
        const pattern = `session:${sessionId}:*`;
        const keys = await redisService.keys(pattern);
        if (keys.length > 0) {
          await redisService.del(keys);
        }
        console.log(`✅ Session ${sessionId} deleted from Redis`);
        return true;
      } catch (error) {
        console.error('Redis error in deleteSession:', error);
        return this.sessions.delete(sessionId);
      }
    }

    return this.sessions.delete(sessionId);
  }

  // Clean up old sessions from in-memory storage only
  // Redis handles TTL automatically
  cleanupOldSessions() {
    if (!this.useRedis) {
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      for (const [sessionId, session] of this.sessions.entries()) {
        if (session.lastUpdated < oneDayAgo) {
          this.sessions.delete(sessionId);
        }
      }
    }
  }
}

export const sessionManager = new SessionManager();

// Run cleanup every hour (only for in-memory sessions)
setInterval(() => {
  sessionManager.cleanupOldSessions();
}, 60 * 60 * 1000);

// Initialize on module load
sessionManager.initialize().catch(err => {
  console.error('Failed to initialize session manager:', err);
});
