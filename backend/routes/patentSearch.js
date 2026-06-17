import express from 'express';
import { patentSearchService } from '../services/patentSearchService.js';
import { sessionManager } from '../services/sessionManager.js';

export const patentSearchRouter = express.Router();

/**
 * POST /api/patent-search/:sessionId/analyze
 * Trigger similarity analysis for a patent draft
 */
patentSearchRouter.post('/:sessionId/analyze', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { searchDepth = 6 } = req.body;

    // Validate session exists
    const session = await sessionManager.getSession(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // Validate that claims exist
    if (!session.patentData.claims || session.patentData.claims.length === 0) {
      return res.status(400).json({
        error: 'No claims found in patent draft',
        message: 'Please complete the claims section before analyzing similarity.',
      });
    }

    console.log(`Starting patent similarity analysis for session ${sessionId}`);

    // Perform similarity analysis
    const results = await patentSearchService.findSimilarPatents(sessionId, searchDepth);

    res.json(results);
  } catch (error) {
    console.error('Patent search analysis error:', error);
    res.status(500).json({
      error: error.message,
      message: 'Failed to perform similarity analysis',
    });
  }
});

/**
 * GET /api/patent-search/:sessionId/results
 * Get cached similarity analysis results
 */
patentSearchRouter.get('/:sessionId/results', async (req, res) => {
  try {
    const { sessionId } = req.params;

    // Validate session exists
    const session = await sessionManager.getSession(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // Get cached results
    const results = await patentSearchService.getCachedResults(sessionId);

    if (!results) {
      return res.status(404).json({
        error: 'No results found',
        message: 'No similarity analysis has been performed yet. Please run analysis first.',
      });
    }

    res.json(results);
  } catch (error) {
    console.error('Get results error:', error);
    res.status(500).json({
      error: error.message,
      message: 'Failed to retrieve results',
    });
  }
});

/**
 * POST /api/patent-search/:sessionId/refresh
 * Clear cache and re-run similarity analysis
 */
patentSearchRouter.post('/:sessionId/refresh', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { searchDepth = 6 } = req.body;

    // Validate session exists
    const session = await sessionManager.getSession(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // Clear cached results
    await patentSearchService.clearCache(sessionId);

    console.log(`Refreshing patent similarity analysis for session ${sessionId}`);

    // Perform fresh analysis
    const results = await patentSearchService.findSimilarPatents(sessionId, searchDepth);

    res.json({
      ...results,
      refreshed: true,
    });
  } catch (error) {
    console.error('Patent search refresh error:', error);
    res.status(500).json({
      error: error.message,
      message: 'Failed to refresh similarity analysis',
    });
  }
});

/**
 * DELETE /api/patent-search/:sessionId/results
 * Clear similarity analysis results for a session
 */
patentSearchRouter.delete('/:sessionId/results', async (req, res) => {
  try {
    const { sessionId } = req.params;

    // Validate session exists
    const session = await sessionManager.getSession(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // Clear cached results
    await patentSearchService.clearCache(sessionId);

    res.json({
      message: 'Similarity results cleared successfully',
    });
  } catch (error) {
    console.error('Clear results error:', error);
    res.status(500).json({
      error: error.message,
      message: 'Failed to clear results',
    });
  }
});

/**
 * GET /api/patent-search/health
 * Health check endpoint for patent search service
 */
patentSearchRouter.get('/health', (req, res) => {
  const tavilyConfigured = !!process.env.TAVILY_API_KEY;
  
  res.json({
    status: 'ok',
    searchMethod: 'Tavily with Intelligent Progressive Keywords',
    tavilyConfigured,
    message: tavilyConfigured
      ? 'Patent search service is ready (using Tavily with intelligent keywords)'
      : 'Tavily API key not configured. Please add TAVILY_API_KEY to .env file.',
  });
});
