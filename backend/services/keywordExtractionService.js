/**
 * KeywordExtractionService - Intelligent keyword extraction from patent claims
 * Identifies technical terms, novelty indicators, and domain-specific vocabulary
 */
export class KeywordExtractionService {
  constructor() {
    // Patent-specific technical indicators (weighted higher)
    this.technicalIndicators = new Set([
      'system', 'method', 'apparatus', 'device', 'sensor', 'processor',
      'controller', 'module', 'component', 'circuit', 'mechanism', 'interface',
      'algorithm', 'process', 'technique', 'network', 'server', 'client',
      'database', 'engine', 'platform', 'framework', 'protocol', 'application',
      'software', 'hardware', 'firmware', 'machine', 'computer', 'electronic',
      'digital', 'optical', 'mechanical', 'chemical', 'biological', 'medical',
      'pharmaceutical', 'semiconductor', 'wireless', 'communication', 'transmission'
    ]);

    // Domain-specific technical terms (weighted higher)
    this.domainTerms = new Set([
      'neural', 'quantum', 'blockchain', 'encryption', 'authentication',
      'biometric', 'genomic', 'protein', 'molecule', 'compound', 'catalyst',
      'transistor', 'antenna', 'amplifier', 'oscillator', 'modulator',
      'detector', 'transducer', 'actuator', 'valve', 'pump', 'motor',
      'battery', 'capacitor', 'resistor', 'inductor', 'diode', 'laser',
      'photon', 'electron', 'ion', 'plasma', 'crystal', 'polymer'
    ]);

    // Patent claim structural keywords (lower weight but important)
    this.structuralTerms = new Set([
      'comprising', 'including', 'having', 'containing', 'wherein',
      'configured', 'adapted', 'coupled', 'connected', 'attached',
      'disposed', 'positioned', 'arranged', 'operative', 'operable'
    ]);

    // Common stopwords (filter out)
    this.stopWords = new Set([
      'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
      'of', 'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'been',
      'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
      'should', 'could', 'may', 'might', 'must', 'can', 'this', 'that',
      'these', 'those', 'said', 'such', 'one', 'two', 'first', 'second'
    ]);
  }

  /**
   * Extract important keywords from patent claims
   * @param {Array<string>} claims - Array of claim strings
   * @param {Object} options - Extraction options
   * @returns {Object} - Extracted keywords with scores
   */
  extractKeywords(claims, options = {}) {
    const {
      maxKeywords = 12,
      includeIndependent = true,
      includeDependent = true,
      minWordLength = 4,
      includePhrases = true,
    } = options;

    if (!claims || claims.length === 0) {
      return { keywords: [], phrases: [], technicalTerms: [] };
    }

    // Step 1: Identify independent and dependent claims
    const { independent, dependent } = this.categorizeClaimss(claims);

    // Step 2: Extract keywords from independent claims (higher weight)
    const independentKeywords = includeIndependent 
      ? this.extractFromClaims(independent, 2.0)
      : new Map();

    // Step 3: Extract keywords from dependent claims (lower weight)
    const dependentKeywords = includeDependent
      ? this.extractFromClaims(dependent, 1.0)
      : new Map();

    // Step 4: Merge and score keywords
    const allKeywords = this.mergeKeywordScores(independentKeywords, dependentKeywords);

    // Step 5: Extract technical phrases
    const phrases = includePhrases 
      ? this.extractTechnicalPhrases(claims)
      : [];

    // Step 6: Identify technical terms specifically
    const technicalTerms = this.identifyTechnicalTerms(allKeywords);

    // Step 7: Sort by relevance score
    const sortedKeywords = Array.from(allKeywords.entries())
      .map(([word, score]) => ({ word, score }))
      .sort((a, b) => b.score - a.score)
      .slice(0, maxKeywords);

    return {
      keywords: sortedKeywords.map(k => k.word),
      keywordsWithScores: sortedKeywords,
      phrases: phrases.slice(0, 5),
      technicalTerms: technicalTerms.slice(0, 8),
    };
  }

  /**
   * Categorize claims into independent and dependent
   * @param {Array<string>} claims - Claims array
   * @returns {Object} - Categorized claims
   */
  categorizeClaimss(claims) {
    const independent = [];
    const dependent = [];

    claims.forEach(claim => {
      const lowerClaim = claim.toLowerCase();
      // Dependent claims reference other claims
      if (lowerClaim.match(/\bclaim\s+\d+/i)) {
        dependent.push(claim);
      } else {
        independent.push(claim);
      }
    });

    return { independent, dependent };
  }

  /**
   * Extract and score keywords from claims
   * @param {Array<string>} claims - Claims to extract from
   * @param {number} weightMultiplier - Weight multiplier for these claims
   * @returns {Map} - Keyword scores
   */
  extractFromClaims(claims, weightMultiplier = 1.0) {
    const keywordScores = new Map();

    claims.forEach(claim => {
      const words = this.tokenize(claim);
      
      words.forEach(word => {
        if (this.shouldIncludeWord(word)) {
          const score = this.calculateWordScore(word) * weightMultiplier;
          keywordScores.set(word, (keywordScores.get(word) || 0) + score);
        }
      });
    });

    return keywordScores;
  }

  /**
   * Tokenize claim text
   * @param {string} text - Claim text
   * @returns {Array<string>} - Tokens
   */
  tokenize(text) {
    return text
      .toLowerCase()
      .replace(/[^\w\s-]/g, ' ') // Keep hyphens for compound terms
      .split(/\s+/)
      .filter(word => word.length > 0);
  }

  /**
   * Determine if word should be included
   * @param {string} word - Word to check
   * @returns {boolean} - Should include
   */
  shouldIncludeWord(word) {
    return (
      word.length >= 4 &&
      !this.stopWords.has(word) &&
      !/^\d+$/.test(word) && // Not pure number
      !this.structuralTerms.has(word) // Not just structural
    );
  }

  /**
   * Calculate relevance score for a word
   * @param {string} word - Word to score
   * @returns {number} - Relevance score
   */
  calculateWordScore(word) {
    let score = 1.0;

    // Technical indicator boost
    if (this.technicalIndicators.has(word)) {
      score *= 3.0;
    }

    // Domain-specific term boost
    if (this.domainTerms.has(word)) {
      score *= 4.0;
    }

    // Longer technical words are often more specific
    if (word.length >= 8) {
      score *= 1.5;
    }

    // Compound words (hyphenated) are often technical
    if (word.includes('-')) {
      score *= 2.0;
    }

    // Words with numbers often indicate versions/models
    if (/\d/.test(word) && !/^\d+$/.test(word)) {
      score *= 1.3;
    }

    return score;
  }

  /**
   * Merge keyword scores from multiple sources
   * @param {...Map} scoreMaps - Maps of keyword scores
   * @returns {Map} - Combined scores
   */
  mergeKeywordScores(...scoreMaps) {
    const merged = new Map();

    scoreMaps.forEach(scoreMap => {
      scoreMap.forEach((score, word) => {
        merged.set(word, (merged.get(word) || 0) + score);
      });
    });

    return merged;
  }

  /**
   * Extract multi-word technical phrases
   * @param {Array<string>} claims - Claims array
   * @returns {Array<string>} - Technical phrases
   */
  extractTechnicalPhrases(claims, maxPhrases = 10) {
    const phrases = new Map();

    claims.forEach(claim => {
      // Extract 2-3 word phrases that contain technical terms
      const words = this.tokenize(claim);
      
      for (let i = 0; i < words.length - 1; i++) {
        // 2-word phrases
        if (this.isTechnicalPhrase([words[i], words[i + 1]])) {
          const phrase = `${words[i]} ${words[i + 1]}`;
          phrases.set(phrase, (phrases.get(phrase) || 0) + 1);
        }

        // 3-word phrases
        if (i < words.length - 2 && this.isTechnicalPhrase([words[i], words[i + 1], words[i + 2]])) {
          const phrase = `${words[i]} ${words[i + 1]} ${words[i + 2]}`;
          phrases.set(phrase, (phrases.get(phrase) || 0) + 1);
        }
      }
    });

    // Sort by frequency and return top phrases
    return Array.from(phrases.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, maxPhrases)
      .map(([phrase]) => phrase);
  }

  /**
   * Check if words form a technical phrase
   * @param {Array<string>} words - Words in phrase
   * @returns {boolean} - Is technical
   */
  isTechnicalPhrase(words) {
    // At least one word should be technical
    const hasTechnicalWord = words.some(w => 
      this.technicalIndicators.has(w) || 
      this.domainTerms.has(w) ||
      w.length >= 8
    );

    // No stopwords
    const hasStopword = words.some(w => this.stopWords.has(w));

    return hasTechnicalWord && !hasStopword;
  }

  /**
   * Identify specifically technical terms from keyword list
   * @param {Map} keywordScores - Keyword scores
   * @returns {Array<string>} - Technical terms
   */
  identifyTechnicalTerms(keywordScores) {
    return Array.from(keywordScores.entries())
      .filter(([word]) => 
        this.technicalIndicators.has(word) || 
        this.domainTerms.has(word) ||
        word.length >= 9
      )
      .sort((a, b) => b[1] - a[1])
      .map(([word]) => word);
  }

  /**
   * Generate search query from extracted keywords
   * @param {Object} extractedData - Output from extractKeywords
   * @param {Object} options - Query options
   * @returns {string} - Optimized search query
   */
  generateSearchQuery(extractedData, options = {}) {
    const {
      usePatentPrefix = true,
      maxLength = 100,
      prioritizePhrases = true,
    } = options;

    const { keywords, phrases, technicalTerms } = extractedData;

    // Build query with prioritization
    const queryParts = [];

    // Add top technical phrases (most specific)
    if (prioritizePhrases && phrases.length > 0) {
      queryParts.push(...phrases.slice(0, 2).map(p => `"${p}"`));
    }

    // Add top technical terms
    if (technicalTerms.length > 0) {
      queryParts.push(...technicalTerms.slice(0, 3));
    }

    // Add other high-value keywords
    const remainingKeywords = keywords
      .filter(k => !technicalTerms.includes(k))
      .slice(0, 5);
    queryParts.push(...remainingKeywords);

    // Build final query
    let query = queryParts.join(' ').substring(0, maxLength).trim();

    // Add patent prefix
    if (usePatentPrefix) {
      query = `US patent ${query}`;
    }

    return query;
  }

  /**
   * Analyze keyword extraction quality
   * @param {Object} extractedData - Extracted keywords
   * @returns {Object} - Quality metrics
   */
  analyzeExtractionQuality(extractedData) {
    const { keywords, technicalTerms, phrases } = extractedData;

    const technicalRatio = technicalTerms.length / Math.max(keywords.length, 1);
    const phraseCount = phrases.length;
    const avgKeywordLength = keywords.reduce((sum, k) => sum + k.length, 0) / keywords.length;

    return {
      technicalRatio,
      phraseCount,
      avgKeywordLength,
      quality: technicalRatio > 0.4 && avgKeywordLength > 6 ? 'high' : 
               technicalRatio > 0.2 && avgKeywordLength > 5 ? 'medium' : 'low',
      recommendations: this.generateRecommendations(technicalRatio, phraseCount, avgKeywordLength),
    };
  }

  /**
   * Generate recommendations for improving keyword extraction
   * @param {number} technicalRatio - Ratio of technical terms
   * @param {number} phraseCount - Number of phrases
   * @param {number} avgLength - Average keyword length
   * @returns {Array<string>} - Recommendations
   */
  generateRecommendations(technicalRatio, phraseCount, avgLength) {
    const recommendations = [];

    if (technicalRatio < 0.3) {
      recommendations.push('Consider using more technical terminology in claims');
    }

    if (phraseCount < 2) {
      recommendations.push('Include more specific technical phrases (e.g., "machine learning algorithm")');
    }

    if (avgLength < 5) {
      recommendations.push('Use more specific technical terms rather than generic words');
    }

    return recommendations;
  }
}

export const keywordExtractionService = new KeywordExtractionService();
