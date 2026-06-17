import { v4 as uuidv4 } from 'uuid';

/**
 * ClaimAnalysisService - Analyzes patent claims for qualitative similarity
 * Goes beyond text matching to understand claim structure and novelty
 */
export class ClaimAnalysisService {
  /**
   * Parse claims into independent and dependent claims
   * @param {Array<string>} claims - Array of claim strings
   * @returns {Object} - Structured claim data
   */
  parseClaimStructure(claims) {
    if (!claims || claims.length === 0) {
      return { independent: [], dependent: [] };
    }

    const structured = {
      independent: [],
      dependent: [],
      claimMap: new Map(),
    };

    claims.forEach((claimText, index) => {
      const claimNumber = index + 1;
      
      // Detect if dependent (references other claims)
      const dependencyPattern = /\bclaim\s+(\d+)/i;
      const multiDependencyPattern = /\bclaims?\s+(\d+(?:\s*[-,]\s*\d+)*)/i;
      
      const match = claimText.match(multiDependencyPattern) || claimText.match(dependencyPattern);
      
      const claim = {
        number: claimNumber,
        text: claimText,
        isIndependent: !match,
        dependencies: [],
        elements: this.extractClaimElements(claimText),
        limitations: this.extractLimitations(claimText),
        technicalFeatures: this.extractTechnicalFeatures(claimText),
      };

      if (match) {
        // Parse dependency numbers
        const depStr = match[1];
        const depNumbers = depStr.match(/\d+/g).map(n => parseInt(n));
        claim.dependencies = depNumbers;
      }

      structured.claimMap.set(claimNumber, claim);
      
      if (claim.isIndependent) {
        structured.independent.push(claim);
      } else {
        structured.dependent.push(claim);
      }
    });

    return structured;
  }

  /**
   * Extract structural elements from a claim
   * @param {string} claimText - Claim text
   * @returns {Array<string>} - List of elements
   */
  extractClaimElements(claimText) {
    const elements = [];
    
    // Common patent claim patterns
    const patterns = [
      /\bcomprising\s+([^;,.]+)/gi,
      /\bincluding\s+([^;,.]+)/gi,
      /\bhaving\s+([^;,.]+)/gi,
      /\bwherein\s+([^;,.]+)/gi,
      /\bconfigured\s+to\s+([^;,.]+)/gi,
      /\badapted\s+to\s+([^;,.]+)/gi,
    ];

    patterns.forEach(pattern => {
      let match;
      while ((match = pattern.exec(claimText)) !== null) {
        elements.push(match[1].trim());
      }
    });

    return elements;
  }

  /**
   * Extract limitations from a claim
   * @param {string} claimText - Claim text
   * @returns {Array<string>} - List of limitations
   */
  extractLimitations(claimText) {
    const limitations = [];
    
    // Look for limiting phrases
    const patterns = [
      /\bonly\s+([^;,.]+)/gi,
      /\bexclusively\s+([^;,.]+)/gi,
      /\bsolely\s+([^;,.]+)/gi,
      /\bnot\s+([^;,.]+)/gi,
      /\bwithout\s+([^;,.]+)/gi,
    ];

    patterns.forEach(pattern => {
      let match;
      while ((match = pattern.exec(claimText)) !== null) {
        limitations.push(match[0].trim());
      }
    });

    return limitations;
  }

  /**
   * Extract technical features from a claim
   * @param {string} claimText - Claim text
   * @returns {Array<string>} - List of technical features
   */
  extractTechnicalFeatures(claimText) {
    const features = [];
    
    // Common technical indicators
    const indicators = [
      'system', 'method', 'apparatus', 'device', 'sensor', 'processor',
      'controller', 'module', 'component', 'circuit', 'mechanism',
      'algorithm', 'process', 'technique', 'interface', 'network',
    ];

    const words = claimText.toLowerCase().split(/\s+/);
    indicators.forEach(indicator => {
      if (words.includes(indicator)) {
        // Extract context around the indicator
        const index = words.indexOf(indicator);
        const start = Math.max(0, index - 3);
        const end = Math.min(words.length, index + 4);
        features.push(words.slice(start, end).join(' '));
      }
    });

    return [...new Set(features)]; // Remove duplicates
  }

  /**
   * Analyze qualitative similarity between user claims and prior art
   * @param {Object} userClaimStructure - Structured user claims
   * @param {Array<Object>} priorArtPatents - Prior art patents
   * @returns {Object} - Claim-level similarity analysis
   */
  async analyzeClaimSimilarity(userClaimStructure, priorArtPatents) {
    const analysis = {
      independentClaimAnalysis: [],
      dependentClaimAnalysis: [],
      overallAssessment: null,
    };

    // Analyze independent claims
    for (const indepClaim of userClaimStructure.independent) {
      const claimAnalysis = await this.analyzeIndividualClaim(
        indepClaim,
        priorArtPatents,
        'independent'
      );
      analysis.independentClaimAnalysis.push(claimAnalysis);
    }

    // Analyze dependent claims
    for (const depClaim of userClaimStructure.dependent) {
      const claimAnalysis = await this.analyzeIndividualClaim(
        depClaim,
        priorArtPatents,
        'dependent'
      );
      analysis.dependentClaimAnalysis.push(claimAnalysis);
    }

    // Calculate overall assessment
    analysis.overallAssessment = this.calculateOverallAssessment(analysis);

    return analysis;
  }

  /**
   * Analyze an individual claim against prior art
   * @param {Object} claim - Claim object
   * @param {Array<Object>} priorArtPatents - Prior art patents
   * @param {string} claimType - 'independent' or 'dependent'
   * @returns {Promise<Object>} - Claim analysis
   */
  async analyzeIndividualClaim(claim, priorArtPatents, claimType) {
    const similarities = [];

    // Compare with each prior art
    for (const priorArt of priorArtPatents) {
      const similarity = this.calculateClaimSimilarity(claim, priorArt);
      
      if (similarity.score > 30) { // Only include significant similarities
        similarities.push({
          priorArt: {
            patentNumber: priorArt.patentNumber,
            title: priorArt.title,
            url: priorArt.url,
          },
          score: similarity.score,
          matchedElements: similarity.matchedElements,
          matchedFeatures: similarity.matchedFeatures,
          noveltyGaps: similarity.noveltyGaps,
          recommendation: this.generateRecommendation(similarity),
        });
      }
    }

    // Sort by score descending
    similarities.sort((a, b) => b.score - a.score);

    return {
      claimNumber: claim.number,
      claimType,
      claimText: claim.text.substring(0, 200) + '...', // Truncate for overview
      isIndependent: claim.isIndependent,
      elements: claim.elements,
      technicalFeatures: claim.technicalFeatures,
      similarities: similarities.slice(0, 3), // Top 3 most similar
      overallRisk: this.assessRisk(similarities),
      suggestedModifications: this.suggestModifications(claim, similarities),
    };
  }

  /**
   * Calculate similarity between a claim and prior art
   * @param {Object} claim - User claim
   * @param {Object} priorArt - Prior art patent
   * @returns {Object} - Similarity details
   */
  calculateClaimSimilarity(claim, priorArt) {
    const priorArtText = (priorArt.abstract || '').toLowerCase();
    const claimTextLower = claim.text.toLowerCase();

    let score = 0;
    const matchedElements = [];
    const matchedFeatures = [];
    const noveltyGaps = [];

    // Check element overlap
    claim.elements.forEach(element => {
      const elementLower = element.toLowerCase();
      if (priorArtText.includes(elementLower) || 
          this.semanticSimilarity(elementLower, priorArtText) > 0.7) {
        matchedElements.push(element);
        score += 15;
      } else {
        noveltyGaps.push(element);
      }
    });

    // Check technical feature overlap
    claim.technicalFeatures.forEach(feature => {
      const featureLower = feature.toLowerCase();
      if (priorArtText.includes(featureLower) ||
          this.semanticSimilarity(featureLower, priorArtText) > 0.6) {
        matchedFeatures.push(feature);
        score += 10;
      } else {
        noveltyGaps.push(feature);
      }
    });

    // Text overlap bonus
    const textSimilarity = this.calculateTextOverlap(claimTextLower, priorArtText);
    score += textSimilarity * 30;

    // Cap at 100
    score = Math.min(100, Math.round(score));

    return {
      score,
      matchedElements,
      matchedFeatures,
      noveltyGaps,
      textSimilarity,
    };
  }

  /**
   * Simple semantic similarity check
   * @param {string} text1 - First text
   * @param {string} text2 - Second text
   * @returns {number} - Similarity score 0-1
   */
  semanticSimilarity(text1, text2) {
    // Simple token overlap-based similarity
    const tokens1 = new Set(text1.split(/\s+/).filter(t => t.length > 3));
    const tokens2 = new Set(text2.split(/\s+/).filter(t => t.length > 3));
    
    const intersection = new Set([...tokens1].filter(t => tokens2.has(t)));
    const union = new Set([...tokens1, ...tokens2]);
    
    return intersection.size / union.size;
  }

  /**
   * Calculate text overlap percentage
   * @param {string} text1 - First text
   * @param {string} text2 - Second text
   * @returns {number} - Overlap score 0-1
   */
  calculateTextOverlap(text1, text2) {
    const words1 = text1.split(/\s+/);
    const words2 = text2.split(/\s+/);
    
    let matches = 0;
    for (let i = 0; i < words1.length - 4; i++) {
      const phrase = words1.slice(i, i + 5).join(' ');
      if (text2.includes(phrase)) {
        matches++;
      }
    }
    
    return matches / Math.max(1, words1.length - 4);
  }

  /**
   * Assess risk level based on similarities
   * @param {Array<Object>} similarities - Similarity results
   * @returns {string} - Risk level
   */
  assessRisk(similarities) {
    if (similarities.length === 0) return 'low';
    
    const maxScore = Math.max(...similarities.map(s => s.score));
    
    if (maxScore >= 70) return 'high';
    if (maxScore >= 50) return 'medium';
    return 'low';
  }

  /**
   * Generate recommendation for addressing similarity
   * @param {Object} similarity - Similarity analysis
   * @returns {string} - Recommendation text
   */
  generateRecommendation(similarity) {
    const { score, noveltyGaps, matchedElements } = similarity;

    if (score >= 70) {
      return `High similarity detected. Focus on emphasizing these unique aspects: ${noveltyGaps.slice(0, 3).join(', ')}. Consider narrowing claim scope or adding specific limitations.`;
    } else if (score >= 50) {
      return `Moderate similarity. Strengthen differentiation by highlighting: ${noveltyGaps.slice(0, 2).join(', ')}. Consider adding dependent claims for unique features.`;
    } else {
      return `Good differentiation maintained. Continue emphasizing novel aspects.`;
    }
  }

  /**
   * Suggest specific modifications to reduce similarity
   * @param {Object} claim - User claim
   * @param {Array<Object>} similarities - Similarity results
   * @returns {Array<Object>} - Modification suggestions
   */
  suggestModifications(claim, similarities) {
    const modifications = [];

    if (similarities.length === 0) {
      return [{
        type: 'none',
        priority: 'low',
        suggestion: 'No significant similarities detected. Current claim language is strong.',
      }];
    }

    const topSimilarity = similarities[0];

    // Suggestion 1: Emphasize novelty gaps
    if (topSimilarity.noveltyGaps && topSimilarity.noveltyGaps.length > 0) {
      modifications.push({
        type: 'emphasize_novelty',
        priority: 'high',
        suggestion: `Add explicit language emphasizing these unique features: "${topSimilarity.noveltyGaps.slice(0, 2).join('", "')}"`,
        elements: topSimilarity.noveltyGaps.slice(0, 2),
      });
    }

    // Suggestion 2: Add limitations
    if (topSimilarity.score >= 60) {
      modifications.push({
        type: 'add_limitations',
        priority: 'high',
        suggestion: 'Add specific limitations to narrow the claim scope and distinguish from prior art',
        example: 'Consider adding: "wherein said [feature] is specifically configured to..."',
      });
    }

    // Suggestion 3: Rephrase matched elements
    if (topSimilarity.matchedElements && topSimilarity.matchedElements.length > 0) {
      modifications.push({
        type: 'rephrase_elements',
        priority: 'medium',
        suggestion: `Rephrase these elements using alternative technical terms: "${topSimilarity.matchedElements.slice(0, 2).join('", "')}"`,
        elements: topSimilarity.matchedElements.slice(0, 2),
      });
    }

    // Suggestion 4: Create dependent claims
    if (claim.isIndependent && topSimilarity.score >= 50) {
      modifications.push({
        type: 'create_dependent',
        priority: 'medium',
        suggestion: 'Create dependent claims focusing on unique implementation details',
      });
    }

    return modifications;
  }

  /**
   * Calculate overall assessment across all claims
   * @param {Object} analysis - Full claim analysis
   * @returns {Object} - Overall assessment
   */
  calculateOverallAssessment(analysis) {
    const allAnalyses = [
      ...analysis.independentClaimAnalysis,
      ...analysis.dependentClaimAnalysis,
    ];

    if (allAnalyses.length === 0) {
      return {
        overallRisk: 'unknown',
        message: 'No claims to analyze',
      };
    }

    const riskCounts = {
      high: allAnalyses.filter(a => a.overallRisk === 'high').length,
      medium: allAnalyses.filter(a => a.overallRisk === 'medium').length,
      low: allAnalyses.filter(a => a.overallRisk === 'low').length,
    };

    const highRiskClaims = allAnalyses.filter(a => a.overallRisk === 'high');
    const totalClaims = allAnalyses.length;

    let overallRisk;
    let message;

    if (riskCounts.high > 0) {
      overallRisk = 'high';
      message = `${riskCounts.high} claim(s) have high similarity risk. Immediate revision recommended for claims: ${highRiskClaims.map(c => c.claimNumber).join(', ')}`;
    } else if (riskCounts.medium > totalClaims / 2) {
      overallRisk = 'medium';
      message = `${riskCounts.medium} claim(s) have moderate similarity. Review and strengthen differentiation.`;
    } else {
      overallRisk = 'low';
      message = `Claims show good novelty. Continue emphasizing unique features.`;
    }

    return {
      overallRisk,
      message,
      riskBreakdown: riskCounts,
      totalClaims,
      priorityClaims: highRiskClaims.map(c => c.claimNumber),
    };
  }
}

export const claimAnalysisService = new ClaimAnalysisService();
