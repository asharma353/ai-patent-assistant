import express from 'express';
import { overlapAnalysisService } from '../services/overlapAnalysisService.js';
import { suggestionService } from '../services/suggestionService.js';
import { sessionManager } from '../services/sessionManager.js';

export const overlapAnalysisRouter = express.Router();

/**
 * POST /api/overlap/:sessionId/analyze
 * Analyze overlaps between draft patent and similar patents
 */
overlapAnalysisRouter.post('/:sessionId/analyze', async (req, res) => {
  try {
    const { sessionId } = req.params;

    // Validate session exists
    const session = await sessionManager.getSession(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // Validate that similarity analysis has been performed AND completed
    if (!session.similarityResults || !session.similarityResults.similarPatents) {
      return res.status(400).json({
        error: 'No similarity analysis found',
        message: 'Please run patent similarity analysis first before analyzing overlaps.',
      });
    }

    // Validate that similarity analysis has actual results
    if (session.similarityResults.similarPatents.length === 0) {
      return res.status(400).json({
        error: 'No similar patents found',
        message: 'Patent similarity analysis returned no results. Overlap analysis requires similar patents to compare against.',
        noResults: true,
      });
    }

    // Validate that similarity analysis has searchMetadata (indicates completion)
    if (!session.similarityResults.searchMetadata || !session.similarityResults.searchMetadata.timestamp) {
      return res.status(400).json({
        error: 'Similarity analysis incomplete',
        message: 'Please wait for patent similarity analysis to complete before analyzing overlaps.',
        incomplete: true,
      });
    }

    // Validate that patent data exists
    if (!session.patentData) {
      return res.status(400).json({
        error: 'No patent data found',
        message: 'Patent draft is empty.',
      });
    }

    console.log(`Starting overlap analysis for session ${sessionId}...`);

    // Perform overlap analysis
    const overlapResults = await overlapAnalysisService.analyzeOverlaps(
      session.patentData,
      session.similarityResults.similarPatents
    );

    // Store results in session
    const overlapAnalysisData = {
      ...overlapResults,
      updatedAt: new Date().toISOString(),
    };

    // Generate differentiation suggestions for all overlaps, even with 0% overlap
    // This provides preventive language improvements to maximize distinctiveness from prior art
    const itemsNeedingSuggestions = (overlapResults.overlaps || []);

    // If no overlaps detected, create synthetic "differentiation opportunities" from similar patents
    let syntheticOpportunities = [];
    if (itemsNeedingSuggestions.length === 0 && session.similarityResults?.similarPatents?.length > 0) {
      console.log('No overlaps detected - generating preventive differentiation opportunities from similar patents...');
      syntheticOpportunities = await suggestionService.createDifferentiationOpportunities(
        session.patentData,
        session.similarityResults.similarPatents.slice(0, 3) // Top 3 similar patents
      );
      
      // Add these to the overlap results as "differentiation" type
      overlapResults.overlaps = syntheticOpportunities;
      overlapAnalysisData.overlaps = syntheticOpportunities;
    }

    // Save to Redis
    await sessionManager.updateSession(sessionId, {
      overlapAnalysis: overlapAnalysisData
    });

    const allItemsForSuggestions = itemsNeedingSuggestions.length > 0 
      ? itemsNeedingSuggestions 
      : syntheticOpportunities;

    if (allItemsForSuggestions.length > 0) {
      const suggestionType = itemsNeedingSuggestions.length > 0 ? 'overlap fixes' : 'preventive differentiation';
      console.log(`Auto-generating ${suggestionType} suggestions for ${allItemsForSuggestions.length} items...`);
      
      // Generate suggestions in background (don't wait for completion)
      suggestionService.generateBatchSuggestions(
        allItemsForSuggestions,
        session.patentData,
        3 // Max concurrent requests
      ).then(suggestionsMap => {
        // Update items with suggestions
        allItemsForSuggestions.forEach(item => {
          if (suggestionsMap[item.id]) {
            item.suggestions = suggestionsMap[item.id];
            item.status = 'suggestion_generated';
          }
        });
        console.log(`✅ Auto-generated suggestions for ${Object.keys(suggestionsMap).length} items`);
      }).catch(error => {
        console.error('❌ Background suggestion generation error:', error);
      });
    }

    res.json({
      success: true,
      ...overlapResults,
      autoGeneratingSuggestions: allItemsForSuggestions.length,
    });
  } catch (error) {
    console.error('Overlap analysis error:', error);
    res.status(500).json({
      error: error.message,
      message: 'Failed to perform overlap analysis',
    });
  }
});

/**
 * GET /api/overlap/:sessionId/results
 * Get cached overlap analysis results
 */
overlapAnalysisRouter.get('/:sessionId/results', async (req, res) => {
  try {
    const { sessionId } = req.params;

    // Validate session exists
    const session = await sessionManager.getSession(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // Get cached results
    if (!session.overlapAnalysis) {
      return res.status(404).json({
        error: 'No overlap analysis found',
        message: 'Please run overlap analysis first.',
      });
    }

    res.json({
      success: true,
      ...session.overlapAnalysis,
    });
  } catch (error) {
    console.error('Get overlap results error:', error);
    res.status(500).json({
      error: error.message,
      message: 'Failed to retrieve overlap results',
    });
  }
});

/**
 * POST /api/overlap/:sessionId/suggestions
 * Generate suggestions for a specific overlap
 */
overlapAnalysisRouter.post('/:sessionId/suggestions', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { overlapId, numSuggestions = 3 } = req.body;

    if (!overlapId) {
      return res.status(400).json({ error: 'overlapId is required' });
    }

    // Validate session exists
    const session = await sessionManager.getSession(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // Validate overlap analysis exists
    if (!session.overlapAnalysis || !session.overlapAnalysis.overlaps) {
      return res.status(400).json({
        error: 'No overlap analysis found',
        message: 'Please run overlap analysis first.',
      });
    }

    // Find the specific overlap
    const overlap = session.overlapAnalysis.overlaps.find(o => o.id === overlapId);
    if (!overlap) {
      return res.status(404).json({
        error: 'Overlap not found',
        message: `No overlap found with ID: ${overlapId}`,
      });
    }

    console.log(`Generating ${numSuggestions} suggestions for overlap ${overlapId}...`);

    // Generate suggestions
    const suggestions = await suggestionService.generateSuggestions(
      overlap,
      session.patentData,
      numSuggestions
    );

    // Update overlap with suggestions
    overlap.suggestions = suggestions;
    overlap.status = 'suggestion_generated';

    res.json({
      success: true,
      overlapId,
      suggestions,
    });
  } catch (error) {
    console.error('Suggestion generation error:', error);
    res.status(500).json({
      error: error.message,
      message: 'Failed to generate suggestions',
    });
  }
});

/**
 * POST /api/overlap/:sessionId/batch-suggestions
 * Generate suggestions for multiple overlaps
 */
overlapAnalysisRouter.post('/:sessionId/batch-suggestions', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { overlapIds, maxSeverity = 'high' } = req.body;

    // Validate session exists
    const session = await sessionManager.getSession(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // Validate overlap analysis exists
    if (!session.overlapAnalysis || !session.overlapAnalysis.overlaps) {
      return res.status(400).json({
        error: 'No overlap analysis found',
        message: 'Please run overlap analysis first.',
      });
    }

    // Determine which overlaps to process
    let overlapsToProcess;
    if (overlapIds && Array.isArray(overlapIds)) {
      // Process specific overlaps
      overlapsToProcess = session.overlapAnalysis.overlaps.filter(o =>
        overlapIds.includes(o.id)
      );
    } else {
      // Process by severity
      const severityOrder = { high: 3, medium: 2, low: 1 };
      const maxSeverityLevel = severityOrder[maxSeverity] || 3;
      overlapsToProcess = session.overlapAnalysis.overlaps.filter(o =>
        severityOrder[o.severity] >= maxSeverityLevel
      );
    }

    if (overlapsToProcess.length === 0) {
      return res.status(400).json({
        error: 'No overlaps to process',
        message: 'No overlaps match the specified criteria.',
      });
    }

    console.log(`Generating batch suggestions for ${overlapsToProcess.length} overlaps...`);

    // Generate suggestions in batches
    const suggestionsMap = await suggestionService.generateBatchSuggestions(
      overlapsToProcess,
      session.patentData,
      3 // Max concurrent requests
    );

    // Update overlaps with suggestions
    overlapsToProcess.forEach(overlap => {
      if (suggestionsMap[overlap.id]) {
        overlap.suggestions = suggestionsMap[overlap.id];
        overlap.status = 'suggestion_generated';
      }
    });

    res.json({
      success: true,
      processedCount: overlapsToProcess.length,
      suggestions: suggestionsMap,
    });
  } catch (error) {
    console.error('Batch suggestion generation error:', error);
    res.status(500).json({
      error: error.message,
      message: 'Failed to generate batch suggestions',
    });
  }
});

/**
 * POST /api/overlap/:sessionId/apply
 * Apply a suggestion to the patent draft
 */
overlapAnalysisRouter.post('/:sessionId/apply', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { overlapId, suggestionId } = req.body;

    if (!overlapId || !suggestionId) {
      return res.status(400).json({
        error: 'overlapId and suggestionId are required',
      });
    }

    // Validate session exists
    const session = await sessionManager.getSession(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // Validate overlap analysis exists
    if (!session.overlapAnalysis || !session.overlapAnalysis.overlaps) {
      return res.status(400).json({
        error: 'No overlap analysis found',
      });
    }

    // Find the specific overlap
    const overlap = session.overlapAnalysis.overlaps.find(o => o.id === overlapId);
    if (!overlap) {
      return res.status(404).json({
        error: 'Overlap not found',
      });
    }

    // Find the specific suggestion
    if (!overlap.suggestions || overlap.suggestions.length === 0) {
      return res.status(400).json({
        error: 'No suggestions found for this overlap',
        message: 'Generate suggestions first before applying.',
      });
    }

    const suggestion = overlap.suggestions.find(s => s.id === suggestionId);
    if (!suggestion) {
      return res.status(404).json({
        error: 'Suggestion not found',
      });
    }

    console.log(`Applying suggestion ${suggestionId} for overlap ${overlapId}...`);

    // Apply the suggestion to the draft
    const updatedPatentData = suggestionService.applySuggestionToDraft(
      suggestion,
      session.patentData
    );

    // Update session with new patent data
    await sessionManager.updatePatentData(sessionId, updatedPatentData);

    // Mark overlap as resolved
    overlap.status = 'resolved';
    overlap.appliedSuggestion = suggestion;
    overlap.resolvedAt = new Date().toISOString();

    // Re-analyze overlaps for the affected section to get updated scores
    const similarPatents = session.similarityResults?.similarPatents || [];
    const updatedOverlapAnalysis = await overlapAnalysisService.analyzeOverlaps(
      updatedPatentData,
      similarPatents
    );

    // Update session with new overlap analysis
    await sessionManager.updateSession(sessionId, {
      overlapAnalysis: {
        ...updatedOverlapAnalysis,
        updatedAt: new Date().toISOString(),
      }
    });

    // Get updated session
    const updatedSession = await sessionManager.getSession(sessionId);

    res.json({
      success: true,
      message: 'Suggestion applied successfully',
      patentData: updatedSession.patentData,
      overlapAnalysis: updatedSession.overlapAnalysis,
    });
  } catch (error) {
    console.error('Apply suggestion error:', error);
    res.status(500).json({
      error: error.message,
      message: 'Failed to apply suggestion',
    });
  }
});

/**
 * DELETE /api/overlap/:sessionId/results
 * Clear overlap analysis results
 */
overlapAnalysisRouter.delete('/:sessionId/results', async (req, res) => {
  try {
    const { sessionId } = req.params;

    // Validate session exists
    const session = await sessionManager.getSession(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // Clear overlap analysis
    await sessionManager.updateSession(sessionId, {
      overlapAnalysis: null
    });

    res.json({
      success: true,
      message: 'Overlap analysis results cleared successfully',
    });
  } catch (error) {
    console.error('Clear overlap results error:', error);
    res.status(500).json({
      error: error.message,
      message: 'Failed to clear overlap results',
    });
  }
});

/**
 * POST /api/overlap/:sessionId/refresh
 * Re-run overlap analysis with current draft
 */
overlapAnalysisRouter.post('/:sessionId/refresh', async (req, res) => {
  try {
    const { sessionId } = req.params;

    // Validate session exists
    const session = await sessionManager.getSession(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // Validate that similarity analysis exists
    if (!session.similarityResults || !session.similarityResults.similarPatents) {
      return res.status(400).json({
        error: 'No similarity analysis found',
        message: 'Please run patent similarity analysis first.',
      });
    }

    console.log(`Refreshing overlap analysis for session ${sessionId}...`);

    // Re-run overlap analysis
    const overlapResults = await overlapAnalysisService.analyzeOverlaps(
      session.patentData,
      session.similarityResults.similarPatents
    );

    // Update session
    const refreshedOverlapAnalysis = {
      ...overlapResults,
      updatedAt: new Date().toISOString(),
    };

    // Generate differentiation suggestions for all overlaps, even with 0% overlap
    const itemsNeedingSuggestions = (overlapResults.overlaps || []);

    // If no overlaps detected, create synthetic "differentiation opportunities" from similar patents
    let syntheticOpportunities = [];
    if (itemsNeedingSuggestions.length === 0 && session.similarityResults?.similarPatents?.length > 0) {
      console.log('No overlaps detected - generating preventive differentiation opportunities from similar patents...');
      syntheticOpportunities = await suggestionService.createDifferentiationOpportunities(
        session.patentData,
        session.similarityResults.similarPatents.slice(0, 3) // Top 3 similar patents
      );
      
      // Add these to the overlap results as "differentiation" type
      overlapResults.overlaps = syntheticOpportunities;
      refreshedOverlapAnalysis.overlaps = syntheticOpportunities;
    }

    // Save to Redis
    await sessionManager.updateSession(sessionId, {
      overlapAnalysis: refreshedOverlapAnalysis
    });

    const allItemsForSuggestions = itemsNeedingSuggestions.length > 0 
      ? itemsNeedingSuggestions 
      : syntheticOpportunities;

    if (allItemsForSuggestions.length > 0) {
      const suggestionType = itemsNeedingSuggestions.length > 0 ? 'overlap fixes' : 'preventive differentiation';
      console.log(`Auto-generating ${suggestionType} suggestions for ${allItemsForSuggestions.length} items...`);
      
      // Generate suggestions in background (don't wait for completion)
      suggestionService.generateBatchSuggestions(
        allItemsForSuggestions,
        session.patentData,
        3 // Max concurrent requests
      ).then(suggestionsMap => {
        // Update items with suggestions
        allItemsForSuggestions.forEach(item => {
          if (suggestionsMap[item.id]) {
            item.suggestions = suggestionsMap[item.id];
            item.status = 'suggestion_generated';
          }
        });
        console.log(`✅ Auto-generated suggestions for ${Object.keys(suggestionsMap).length} items`);
      }).catch(error => {
        console.error('❌ Background suggestion generation error:', error);
      });
    }

    res.json({
      success: true,
      ...overlapResults,
      refreshed: true,
      autoGeneratingSuggestions: allItemsForSuggestions.length,
    });
  } catch (error) {
    console.error('Refresh overlap analysis error:', error);
    res.status(500).json({
      error: error.message,
      message: 'Failed to refresh overlap analysis',
    });
  }
});

/**
 * POST /api/overlap/:sessionId/validate-suggestion
 * Validate a suggestion maintains technical accuracy
 */
overlapAnalysisRouter.post('/:sessionId/validate-suggestion', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { originalText, revisedText } = req.body;

    if (!originalText || !revisedText) {
      return res.status(400).json({
        error: 'originalText and revisedText are required',
      });
    }

    // Validate session exists
    const session = await sessionManager.getSession(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    console.log('Validating suggestion...');

    // Validate the suggestion
    const validationResult = await suggestionService.validateSuggestion(
      originalText,
      revisedText
    );

    res.json({
      success: true,
      validation: validationResult,
    });
  } catch (error) {
    console.error('Validation error:', error);
    res.status(500).json({
      error: error.message,
      message: 'Failed to validate suggestion',
    });
  }
});

/**
 * GET /api/overlap/:sessionId/stats
 * Get overlap analysis statistics
 */
overlapAnalysisRouter.get('/:sessionId/stats', async (req, res) => {
  try {
    const { sessionId } = req.params;

    // Validate session exists
    const session = await sessionManager.getSession(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    if (!session.overlapAnalysis) {
      return res.status(404).json({
        error: 'No overlap analysis found',
      });
    }

    // Calculate additional statistics
    const resolvedCount = session.overlapAnalysis.overlaps.filter(
      o => o.status === 'resolved'
    ).length;
    const pendingCount = session.overlapAnalysis.overlaps.filter(
      o => o.status === 'pending'
    ).length;
    const withSuggestionsCount = session.overlapAnalysis.overlaps.filter(
      o => o.suggestions && o.suggestions.length > 0
    ).length;

    res.json({
      success: true,
      stats: {
        ...session.overlapAnalysis.stats,
        resolvedCount,
        pendingCount,
        withSuggestionsCount,
        resolutionProgress: session.overlapAnalysis.stats.totalOverlaps > 0
          ? Math.round((resolvedCount / session.overlapAnalysis.stats.totalOverlaps) * 100)
          : 0,
      },
      timestamp: session.overlapAnalysis.timestamp,
      updatedAt: session.overlapAnalysis.updatedAt,
    });
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({
      error: error.message,
      message: 'Failed to retrieve statistics',
    });
  }
});
