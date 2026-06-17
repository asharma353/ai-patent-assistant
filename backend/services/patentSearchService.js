import { tavilyService } from './tavilyService.js';
import { similarityService } from './similarityService.js';
import { sessionManager } from './sessionManager.js';
import { googlePatentsService } from './googlePatentsService.js';
import { diagnosticService } from './diagnosticService.js';

/**
 * PatentSearchService - Orchestrates patent search and similarity analysis
 */
export class PatentSearchService {
  constructor() {
    // Cache search results to avoid redundant API calls
    this.searchCache = new Map();
  }

  /**
   * Find similar patents and calculate similarity scores
   * @param {string} sessionId - Session ID
   * @param {number} searchDepth - Number of patents to search for (default: 6)
   * @returns {Promise<Object>} - Search results with ranked patents
   */
  async findSimilarPatents(sessionId, searchDepth = 6) {
    try {
      // Get session data
      const session = await sessionManager.getSession(sessionId);
      if (!session) {
        throw new Error('Session not found');
      }

      const { patentData } = session;

      // Validate that we have claims to search with
      if (!patentData.claims || patentData.claims.length === 0) {
        throw new Error('No claims found in patent draft. Please complete the claims section first.');
      }

      console.log(`Searching for similar patents for session ${sessionId}...`);

      // Check cache first
      const cacheKey = this.generateCacheKey(patentData.claims);
      if (this.searchCache.has(cacheKey)) {
        console.log('Returning cached search results');
        return this.searchCache.get(cacheKey);
      }

      // Step 1: Search for patents using Tavily with intelligent progressive keywords
      const foundPatents = await tavilyService.searchPatents(
        patentData.claims,
        searchDepth
      );

      if (!foundPatents || foundPatents.length === 0) {
        const result = {
          success: true,
          similarPatents: [],
          analysis: {
            message: 'No similar patents found. Your invention appears highly novel!',
            noveltyIndicator: 'high',
            totalPatentsAnalyzed: 0,
          },
          searchMetadata: {
            searchDepth,
            resultsFound: 0,
            timestamp: new Date().toISOString(),
          },
        };

        this.searchCache.set(cacheKey, result);
        return result;
      }

      console.log(`Found ${foundPatents.length} patents, enriching with full data...`);

      // Step 1.5: Enrich patents with full data from Google Patents (Phase 1 Enhancement)
      const enrichedPatents = await googlePatentsService.enrichPatentData(foundPatents);
      
      console.log(`Enriched ${enrichedPatents.length} patents with claims and CPC codes, calculating similarity...`);
      
      // DIAGNOSTIC: Check enrichment quality
      console.log('\n🔍 ENRICHMENT DIAGNOSTICS:');
      enrichedPatents.forEach((patent, idx) => {
        const diag = diagnosticService.diagnoseEnrichment(foundPatents[idx], patent);
        if (diag.hasIssues) {
          console.log(`⚠️  Patent ${patent.patentNumber} has extraction issues`);
        }
      });

      // Step 2: Calculate similarity scores and rank (using enriched data)
      const rankedPatents = await similarityService.getTopSimilar(
        patentData,
        enrichedPatents,
        10 // Top 10 for comprehensive overlap analysis
      );

      // Step 3: Generate analysis summary
      const analysis = similarityService.generateAnalysisSummary(rankedPatents);

      // Step 4: Format results
      const result = {
        success: true,
        similarPatents: rankedPatents.map(patent => ({
          patentNumber: patent.patentNumber,
          title: patent.title,
          abstract: patent.abstract,
          url: patent.url,
          similarityScore: patent.similarity,
          similarityBreakdown: patent.similarityBreakdown,
          weights: patent.weights,
        })),
        analysis: {
          ...analysis,
          recommendations: this.generateRecommendations(rankedPatents, analysis),
        },
        searchMetadata: {
          searchDepth,
          resultsFound: foundPatents.length,
          enrichedPatents: enrichedPatents.length,
          topResultsReturned: rankedPatents.length,
          timestamp: new Date().toISOString(),
          phase1Enhanced: true, // Flag indicating Phase 1 improvements are active
        },
      };

      // Cache the results
      this.searchCache.set(cacheKey, result);

      // Store results in session for persistence
      await sessionManager.updateSession(sessionId, {
        similarityResults: result
      });

      console.log('Patent similarity analysis complete');
      return result;
    } catch (error) {
      console.error('Patent search error:', error);
      throw error;
    }
  }

  /**
   * Generate cache key from claims
   * @param {Array<string>} claims - Patent claims
   * @returns {string} - Cache key
   */
  generateCacheKey(claims) {
    // Simple hash of claims text
    const claimsText = claims.join('|');
    return Buffer.from(claimsText).toString('base64').substring(0, 50);
  }

  /**
   * Generate recommendations based on similarity analysis
   * @param {Array<Object>} rankedPatents - Top similar patents
   * @param {Object} analysis - Analysis summary
   * @returns {Array<string>} - Array of recommendation strings
   */
  generateRecommendations(rankedPatents, analysis) {
    const recommendations = [];

    if (analysis.maxSimilarity > 80) {
      recommendations.push(
        'High similarity detected with existing patents. Consider revising claims to emphasize unique features.'
      );
      recommendations.push(
        'Review the most similar patents and identify specific differences in your invention.'
      );
      recommendations.push(
        'Consider adding dependent claims that focus on novel aspects not found in prior art.'
      );
    } else if (analysis.maxSimilarity > 60) {
      recommendations.push(
        'Moderate similarity found. Ensure your claims clearly distinguish your invention from prior art.'
      );
      recommendations.push(
        'Consider strengthening the technical distinctions in your detailed description.'
      );
    } else if (analysis.maxSimilarity > 40) {
      recommendations.push(
        'Good level of novelty detected. Your invention shows distinct characteristics.'
      );
      recommendations.push(
        'Review similar patents to ensure all novel aspects are captured in your claims.'
      );
    } else {
      recommendations.push(
        'Excellent novelty! Your invention appears significantly different from existing patents.'
      );
      recommendations.push(
        'Continue to document all unique features and advantages in your application.'
      );
    }

    // Add specific recommendations based on similarity breakdown
    if (rankedPatents.length > 0) {
      const topPatent = rankedPatents[0];
      const breakdown = topPatent.similarityBreakdown;

      if (breakdown.claims > 70) {
        recommendations.push(
          `High claims similarity (${breakdown.claims}%) with ${topPatent.patentNumber}. Consider more specific claim language.`
        );
      }

      if (breakdown.title > 80) {
        recommendations.push(
          'Consider a more distinctive title that better captures unique aspects of your invention.'
        );
      }
    }

    return recommendations;
  }

  /**
   * Get cached search results for a session
   * @param {string} sessionId - Session ID
   * @returns {Object|null} - Cached results or null
   */
  async getCachedResults(sessionId) {
    const session = await sessionManager.getSession(sessionId);
    if (!session) {
      return null;
    }

    return session.similarityResults || null;
  }

  /**
   * Clear cached results for a session
   * @param {string} sessionId - Session ID
   */
  async clearCache(sessionId) {
    const session = await sessionManager.getSession(sessionId);
    if (session) {
      // Update session to remove similarityResults
      await sessionManager.updateSession(sessionId, {
        similarityResults: null
      });
    }
  }

  /**
   * Clear all cached search results
   */
  clearAllCache() {
    this.searchCache.clear();
    console.log('Search cache cleared');
  }
}

export const patentSearchService = new PatentSearchService();
