import { enhancedSimilarityService } from './enhancedSimilarityService.js';
import { semanticSimilarityService } from './semanticSimilarityService.js';

/**
 * SimilarityService - Calculate similarity scores between patent documents
 * Phase 2: Hybrid TF-IDF + BERT-for-Patents semantic similarity + CPC classification
 */
export class SimilarityService {
  constructor() {
    // Feature flags
    this.useSemanticSimilarity = process.env.USE_SEMANTIC_SIMILARITY === 'true';
    this.semanticWeight = parseFloat(process.env.SEMANTIC_WEIGHT || '0.6');
    this.lexicalWeight = 1 - this.semanticWeight;
  }
  /**
   * Calculate overall similarity between draft patent and a found patent
   * @param {Object} draftPatent - User's draft patent data
   * @param {Object} foundPatent - Patent from search results
   * @returns {Promise<Object>} - Similarity breakdown and total score
   */
  async calculateSimilarity(draftPatent, foundPatent) {
    // Phase 1 Enhancement: Updated weights to include CPC classification
    const weights = {
      claims: 0.50,      // Reduced from 0.60
      abstract: 0.20,    // Reduced from 0.25
      title: 0.10,       // Reduced from 0.15
      cpc: 0.20,         // NEW - CPC classification similarity
    };

    // Calculate individual component scores (async for BERT support)
    // Phase 2: Compare claims to claims if available, else abstract
    const [claimsScore, abstractScore, titleScore] = await Promise.all([
      this.calculateClaimsSimilarity(
        draftPatent.claims || [],
        foundPatent.claims || foundPatent.abstract || '' // Prefer claims over abstract
      ),
      this.calculateTextSimilarity(
        draftPatent.abstract || '',
        foundPatent.abstract || ''
      ),
      this.calculateTextSimilarity(
        draftPatent.title || '',
        foundPatent.title || ''
      )
    ]);

    // Phase 1 Enhancement: Calculate CPC classification similarity
    const cpcScore = this.calculateCPCsimilarity(
      draftPatent.cpcCodes || [],
      foundPatent.cpcCodes || []
    );

    // Calculate weighted total score
    const totalScore = Math.round(
      claimsScore * weights.claims +
      abstractScore * weights.abstract +
      titleScore * weights.title +
      cpcScore * weights.cpc
    );

    return {
      totalScore,
      breakdown: {
        claims: Math.round(claimsScore),
        abstract: Math.round(abstractScore),
        title: Math.round(titleScore),
        cpc: Math.round(cpcScore),
      },
      weights,
    };
  }

  /**
   * Calculate similarity between draft claims and found patent claims/text
   * @param {Array<string>} draftClaims - Array of claim strings
   * @param {Array<string>|string} foundPatentClaims - Claims array or text from found patent
   * @returns {Promise<number>} - Similarity score (0-100)
   */
  async calculateClaimsSimilarity(draftClaims, foundPatentClaims) {
    if (!draftClaims || draftClaims.length === 0 || !foundPatentClaims) {
      return 0;
    }

    // Combine all claims into single text
    const draftText = draftClaims.join(' ');
    
    // Handle both array and string inputs for found patent claims
    const foundText = Array.isArray(foundPatentClaims) 
      ? foundPatentClaims.join(' ')
      : foundPatentClaims;
    
    return await this.calculateTextSimilarity(draftText, foundText);
  }

  /**
   * Calculate similarity between two text strings using hybrid approach
   * Phase 2: Combines TF-IDF (lexical) + BERT-for-Patents (semantic)
   * @param {string} text1 - First text
   * @param {string} text2 - Second text
   * @returns {Promise<number>} - Similarity score (0-100)
   */
  async calculateTextSimilarity(text1, text2) {
    if (!text1 || !text2) {
      return 0;
    }

    // Phase 2: Hybrid approach - combine lexical and semantic similarity
    if (this.useSemanticSimilarity) {
      return await this.calculateHybridSimilarity(text1, text2);
    }
    
    // Fallback: Use proven TF-IDF only
    return this.calculateLexicalSimilarity(text1, text2);
  }

  /**
   * Calculate hybrid similarity (TF-IDF + BERT)
   * @param {string} text1 - First text
   * @param {string} text2 - Second text
   * @returns {Promise<number>} - Similarity score (0-100)
   */
  async calculateHybridSimilarity(text1, text2) {
    try {
      // Calculate both lexical and semantic similarity in parallel
      const [lexicalScore, semanticScore] = await Promise.all([
        Promise.resolve(this.calculateLexicalSimilarity(text1, text2)),
        semanticSimilarityService.calculateSemanticSimilarity(text1, text2)
      ]);

      // Weighted combination
      const hybridScore = (
        lexicalScore * this.lexicalWeight +
        semanticScore * this.semanticWeight
      );

      console.log(`  💡 Hybrid: Lexical=${Math.round(lexicalScore)}% Semantic=${Math.round(semanticScore)}% → ${Math.round(hybridScore)}%`);

      return hybridScore;
    } catch (error) {
      console.error('❌ Hybrid similarity error, falling back to lexical:', error.message);
      return this.calculateLexicalSimilarity(text1, text2);
    }
  }

  /**
   * Calculate lexical similarity (TF-IDF)
   * @param {string} text1 - First text
   * @param {string} text2 - Second text
   * @returns {number} - Similarity score (0-100)
   */
  calculateLexicalSimilarity(text1, text2) {
    // Tokenize and create term frequency vectors
    const tokens1 = this.tokenize(text1);
    const tokens2 = this.tokenize(text2);

    // Get unique terms
    const allTerms = new Set([...tokens1, ...tokens2]);

    // Calculate TF-IDF vectors
    const vector1 = this.createTFIDFVector(tokens1, allTerms);
    const vector2 = this.createTFIDFVector(tokens2, allTerms);

    // Calculate cosine similarity
    const similarity = this.cosineSimilarity(vector1, vector2);

    // Convert to 0-100 scale
    return Math.max(0, Math.min(100, similarity * 100));
  }

  /**
   * Tokenize text into normalized terms
   * @param {string} text - Input text
   * @returns {Array<string>} - Array of tokens
   */
  tokenize(text) {
    // Common stopwords to filter out
    const stopWords = new Set([
      'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
      'of', 'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'been',
      'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
      'should', 'could', 'may', 'might', 'must', 'can', 'this', 'that',
      'these', 'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they',
      'what', 'which', 'who', 'when', 'where', 'why', 'how',
    ]);

    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ') // Remove punctuation
      .split(/\s+/)
      .filter(token => token.length > 2 && !stopWords.has(token));
  }

  /**
   * Create TF-IDF vector for a set of tokens
   * @param {Array<string>} tokens - Array of tokens
   * @param {Set<string>} vocabulary - Set of all unique terms
   * @returns {Map<string, number>} - TF-IDF vector
   */
  createTFIDFVector(tokens, vocabulary) {
    const vector = new Map();
    const tokenCount = tokens.length;

    // Calculate term frequency (TF)
    const termFreq = new Map();
    tokens.forEach(token => {
      termFreq.set(token, (termFreq.get(token) || 0) + 1);
    });

    // Calculate TF-IDF (simplified - without document corpus IDF)
    // Using log-normalized TF
    vocabulary.forEach(term => {
      const tf = termFreq.get(term) || 0;
      const normalizedTF = tf > 0 ? 1 + Math.log(tf) : 0;
      vector.set(term, normalizedTF);
    });

    return vector;
  }

  /**
   * Calculate cosine similarity between two vectors
   * @param {Map} vector1 - First vector
   * @param {Map} vector2 - Second vector
   * @returns {number} - Cosine similarity (0-1)
   */
  cosineSimilarity(vector1, vector2) {
    let dotProduct = 0;
    let magnitude1 = 0;
    let magnitude2 = 0;

    // Get all terms
    const allTerms = new Set([...vector1.keys(), ...vector2.keys()]);

    allTerms.forEach(term => {
      const val1 = vector1.get(term) || 0;
      const val2 = vector2.get(term) || 0;

      dotProduct += val1 * val2;
      magnitude1 += val1 * val1;
      magnitude2 += val2 * val2;
    });

    magnitude1 = Math.sqrt(magnitude1);
    magnitude2 = Math.sqrt(magnitude2);

    if (magnitude1 === 0 || magnitude2 === 0) {
      return 0;
    }

    return dotProduct / (magnitude1 * magnitude2);
  }

  /**
   * Calculate CPC classification similarity
   * CPC codes follow hierarchical structure: Section/Class/Subclass/Group/Subgroup
   * Example: H04L29/06 where H04=Section, L=Class, 29=Subclass, 06=Group
   * @param {Array<string>} draftCPCs - CPC codes from draft patent
   * @param {Array<string>} foundCPCs - CPC codes from found patent
   * @returns {number} - Similarity score (0-100)
   */
  calculateCPCsimilarity(draftCPCs, foundCPCs) {
    if (!draftCPCs || draftCPCs.length === 0 || !foundCPCs || foundCPCs.length === 0) {
      return 0;
    }

    let totalScore = 0;
    let comparisons = 0;

    // Compare each draft CPC with each found CPC
    for (const draftCPC of draftCPCs) {
      for (const foundCPC of foundCPCs) {
        const matchScore = this.compareCPCCodes(draftCPC, foundCPC);
        totalScore += matchScore;
        comparisons++;
      }
    }

    // Average score across all comparisons
    const averageScore = comparisons > 0 ? totalScore / comparisons : 0;

    // Also check for direct matches (bonus)
    const exactMatches = draftCPCs.filter(code => foundCPCs.includes(code)).length;
    const matchBonus = exactMatches > 0 ? Math.min(20, exactMatches * 10) : 0;

    return Math.min(100, averageScore + matchBonus);
  }

  /**
   * Compare two CPC codes hierarchically
   * @param {string} code1 - First CPC code (e.g., "H04L29/06")
   * @param {string} code2 - Second CPC code
   * @returns {number} - Match score (0-100)
   */
  compareCPCCodes(code1, code2) {
    // Exact match
    if (code1 === code2) {
      return 100;
    }

    // Parse CPC structure
    const parts1 = this.parseCPCCode(code1);
    const parts2 = this.parseCPCCode(code2);

    // Section match (first character, e.g., 'H')
    if (parts1.section !== parts2.section) {
      return 0; // Different technology sections = no similarity
    }

    // Class match (first 3 chars, e.g., 'H04')
    if (parts1.class !== parts2.class) {
      return 30; // Same section, different class
    }

    // Subclass match (first 4 chars, e.g., 'H04L')
    if (parts1.subclass !== parts2.subclass) {
      return 50; // Same class, different subclass
    }

    // Main group match (before slash, e.g., 'H04L29')
    if (parts1.mainGroup !== parts2.mainGroup) {
      return 70; // Same subclass, different main group
    }

    // Subgroup similarity (after slash)
    if (parts1.subgroup && parts2.subgroup) {
      const subgroupDiff = Math.abs(parseInt(parts1.subgroup) - parseInt(parts2.subgroup));
      if (subgroupDiff === 0) return 100;
      if (subgroupDiff <= 2) return 90;
      if (subgroupDiff <= 5) return 85;
      return 80;
    }

    return 80; // Same main group
  }

  /**
   * Parse CPC code into hierarchical components
   * @param {string} code - CPC code (e.g., "H04L29/06")
   * @returns {Object} - Parsed components
   */
  parseCPCCode(code) {
    // Remove whitespace
    code = code.replace(/\s+/g, '');

    // Extract components using regex
    // Format: SectionClassSubclass[MainGroup/Subgroup]
    // Example: H04L29/06
    const match = code.match(/^([A-H])(\d{2})([A-Z])(\d+)(?:\/(\d+))?/);

    if (!match) {
      return {
        section: code[0] || '',
        class: code.substring(0, 3) || '',
        subclass: code.substring(0, 4) || '',
        mainGroup: code.split('/')[0] || code,
        subgroup: code.split('/')[1] || null,
      };
    }

    return {
      section: match[1],           // e.g., 'H'
      class: match[1] + match[2],  // e.g., 'H04'
      subclass: match[1] + match[2] + match[3], // e.g., 'H04L'
      mainGroup: match[1] + match[2] + match[3] + match[4], // e.g., 'H04L29'
      subgroup: match[5] || null,  // e.g., '06'
    };
  }

  /**
   * Rank patents by similarity score (descending)
   * @param {Object} draftPatent - User's draft patent
   * @param {Array<Object>} patents - Array of found patents
   * @returns {Promise<Array<Object>>} - Ranked patents with similarity data
   */
  async rankPatents(draftPatent, patents) {
    // Calculate similarity for all patents in parallel
    const rankedPatents = await Promise.all(
      patents.map(async (patent) => {
        const similarity = await this.calculateSimilarity(draftPatent, patent);
        
        return {
          ...patent,
          similarity: similarity.totalScore,
          similarityBreakdown: similarity.breakdown,
          weights: similarity.weights,
        };
      })
    );

    // Sort by similarity score (descending)
    rankedPatents.sort((a, b) => b.similarity - a.similarity);

    return rankedPatents;
  }

  /**
   * Get top N most similar patents
   * @param {Object} draftPatent - User's draft patent
   * @param {Array<Object>} patents - Array of found patents
   * @param {number} topN - Number of top patents to return
   * @returns {Promise<Array<Object>>} - Top N ranked patents
   */
  async getTopSimilar(draftPatent, patents, topN = 5) {
    const ranked = await this.rankPatents(draftPatent, patents);
    return ranked.slice(0, topN);
  }

  /**
   * Generate analysis summary for similar patents
   * @param {Array<Object>} similarPatents - Ranked similar patents
   * @returns {Object} - Analysis summary
   */
  generateAnalysisSummary(similarPatents) {
    if (!similarPatents || similarPatents.length === 0) {
      return {
        averageSimilarity: 0,
        maxSimilarity: 0,
        minSimilarity: 0,
        noveltyIndicator: 'high',
        message: 'No similar patents found. Your invention appears highly novel!',
      };
    }

    const scores = similarPatents.map(p => p.similarity);
    const avgScore = scores.reduce((sum, score) => sum + score, 0) / scores.length;
    const maxScore = Math.max(...scores);
    const minScore = Math.min(...scores);

    let noveltyIndicator = 'high';
    let message = 'Your invention shows good novelty.';

    if (maxScore > 80) {
      noveltyIndicator = 'low';
      message = 'High similarity detected. Consider emphasizing unique aspects in claims.';
    } else if (maxScore > 60) {
      noveltyIndicator = 'medium';
      message = 'Moderate similarity found. Ensure claims highlight novel features.';
    } else {
      noveltyIndicator = 'high';
      message = 'Good novelty detected. Your invention appears distinct from prior art.';
    }

    return {
      averageSimilarity: Math.round(avgScore),
      maxSimilarity: maxScore,
      minSimilarity: minScore,
      noveltyIndicator,
      message,
      totalPatentsAnalyzed: similarPatents.length,
    };
  }
}

export const similarityService = new SimilarityService();
