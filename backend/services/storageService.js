import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const STORAGE_DIR = path.join(__dirname, '..', 'storage', 'sessions');

export class StorageService {
  constructor() {
    // Don't call async in constructor
  }

  /**
   * Ensure storage directory exists
   */
  async ensureStorageDir() {
    try {
      await fs.mkdir(STORAGE_DIR, { recursive: true });
    } catch (error) {
      console.error('Error creating storage directory:', error);
    }
  }

  /**
   * Save a session to disk
   * @param {string} sessionId - The session ID
   * @param {Object} sessionData - The session data to save
   * @param {string} name - Optional custom name for the saved session
   */
  async saveSession(sessionId, sessionData, name = null) {
    try {
      await this.ensureStorageDir();

      const savedSession = {
        ...sessionData,
        savedAt: new Date().toISOString(),
        savedName: name || sessionData.patentData?.title || `Session ${sessionId.slice(0, 8)}`,
      };

      const filePath = path.join(STORAGE_DIR, `${sessionId}.json`);
      await fs.writeFile(filePath, JSON.stringify(savedSession, null, 2), 'utf8');

      return savedSession;
    } catch (error) {
      console.error('Error saving session:', error);
      throw new Error('Failed to save session');
    }
  }

  /**
   * Load a session from disk
   * @param {string} sessionId - The session ID to load
   */
  async loadSession(sessionId) {
    try {
      const filePath = path.join(STORAGE_DIR, `${sessionId}.json`);
      const data = await fs.readFile(filePath, 'utf8');
      return JSON.parse(data);
    } catch (error) {
      if (error.code === 'ENOENT') {
        return null; // Session not found
      }
      console.error('Error loading session:', error);
      throw new Error('Failed to load session');
    }
  }

  /**
   * List all saved sessions
   */
  async listSavedSessions() {
    try {
      await this.ensureStorageDir();

      const files = await fs.readdir(STORAGE_DIR);
      const jsonFiles = files.filter(file => file.endsWith('.json'));

      const sessions = await Promise.all(
        jsonFiles.map(async (file) => {
          try {
            const filePath = path.join(STORAGE_DIR, file);
            const data = await fs.readFile(filePath, 'utf8');
            const session = JSON.parse(data);
            
            return {
              id: session.id,
              savedName: session.savedName,
              savedAt: session.savedAt,
              title: session.patentData?.title || 'Untitled',
              completedSections: session.completedSections || [],
            };
          } catch (error) {
            console.error(`Error reading session file ${file}:`, error);
            return null;
          }
        })
      );

      // Filter out null entries and sort by savedAt date (newest first)
      return sessions
        .filter(session => session !== null)
        .sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt));
    } catch (error) {
      console.error('Error listing sessions:', error);
      throw new Error('Failed to list saved sessions');
    }
  }

  /**
   * Delete a saved session
   * @param {string} sessionId - The session ID to delete
   */
  async deleteSession(sessionId) {
    try {
      const filePath = path.join(STORAGE_DIR, `${sessionId}.json`);
      await fs.unlink(filePath);
      return true;
    } catch (error) {
      if (error.code === 'ENOENT') {
        return false; // Session not found
      }
      console.error('Error deleting session:', error);
      throw new Error('Failed to delete session');
    }
  }

  /**
   * Check if a session exists on disk
   * @param {string} sessionId - The session ID to check
   */
  async sessionExists(sessionId) {
    try {
      const filePath = path.join(STORAGE_DIR, `${sessionId}.json`);
      await fs.access(filePath);
      return true;
    } catch (error) {
      return false;
    }
  }
}

export const storageService = new StorageService();
