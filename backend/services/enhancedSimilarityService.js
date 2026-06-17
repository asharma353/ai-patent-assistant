/**
 * EnhancedSimilarityService - Phase 1 semantic improvements
 * Enhances TF-IDF with patent-specific optimizations:
 * - Domain-aware term weighting
 * - Technical term identification
 * - N-gram context preservation
 * - Patent-specific stopwords
 */
export class EnhancedSimilarityService {
  constructor() {
    // Patent-specific technical indicators
    this.technicalTermPrefixes = new Set([
      'method', 'system', 'apparatus', 'device', 'process', 'circuit',
      'mechanism', 'assembly', 'component', 'module', 'interface',
      'algorithm', 'protocol', 'structure', 'configuration', 'architecture'
    ]);

    // Patent-specific stopwords (less aggressive than generic stopwords)
    // Keep important legal terms like "comprising", "wherein"
    this.patentStopwords = new Set([
      'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
      'of', 'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'been',
      'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
      'should', 'could', 'may', 'might', 'must', 'can', 'this', 'that',
      'these', 'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they'
    ]);

    // Important patent keywords to boost
    this.patentKeywords = new Set([
      'comprising', 'wherein', 'configured', 'coupled', 'connected',
      'adapted', 'operative', 'substantially', 'plurality', 'disposed'
    ]);
  }

  /**
   * Calculate enhanced text similarity with patent-specific optimizations
   * @param {string} text1 - First text
   * @param {string} text2 - Second text
   * @returns {number} - Similarity score (0-100)
   */
  calculateEnhancedSimilarity(text1, text2) {
    if (!text1 || !text2) {
      return 0;
    }

    // Tokenize with n-grams for better context
    const tokens1 = this.tokenizeWithNgrams(text1);
    const tokens2 = this.tokenizeWithNgrams(text2);

    // CRITICAL FIX: Only use unigrams in vocabulary to avoid dilution
    // Bigrams are too specific and rarely match, causing vocabulary explosion
    const allTerms = new Set([...tokens1.unigrams, ...tokens2.unigrams]);
    
    const vector1 = this.createWeightedTFIDFVector(tokens1, allTerms);
    const vector2 = this.createWeightedTFIDFVector(tokens2, allTerms);

    // Calculate cosine similarity based on unigrams
    const unigramSimilarity = this.cosineSimilarity(vector1, vector2);

    // Calculate bigram bonus (reward for matching phrases)
    const bigramBonus = this.calculateBigramBonus(tokens1.bigrams, tokens2.bigrams);

    // Combine: main score from unigrams + small bonus from bigrams
    const finalScore = (unigramSimilarity * 100) + bigramBonus;

    // Convert to 0-100 scale
    return Math.max(0, Math.min(100, finalScore));
  }

  /**
   * Calculate bonus score for matching bigrams
   * @param {Array<string>} bigrams1 - Bigrams from text 1
   * @param {Array<string>} bigrams2 - Bigrams from text 2
   * @returns {number} - Bonus score (0-10)
   */
  calculateBigramBonus(bigrams1, bigrams2) {
    if (!bigrams1.length || !bigrams2.length) {
      return 0;
    }

    // Count matching bigrams
    const matches = bigrams1.filter(bg => bigrams2.includes(bg)).length;
    
    // Calculate percentage of matching bigrams
    const matchRate = matches / Math.min(bigrams1.length, bigrams2.length);
    
    // Convert to bonus (max 10 points)
    return Math.min(10, matchRate * 20);
  }

  /**
   * Tokenize text with unigrams and bigrams for better context
   * @param {string} text - Input text
   * @returns {Object} - {unigrams: [], bigrams: []}
   */
  tokenizeWithNgrams(text) {
    // Normalize text
    const normalized = text
      .toLowerCase()
      .replace(/[^\w\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // Extract unigrams
    const words = normalized.split(' ')
      .filter(word => word.length > 2 && !this.patentStopwords.has(word));

    // Extract bigrams for context
    const bigrams = [];
    for (let i = 0; i < words.length - 1; i++) {
      bigrams.push(`${words[i]}_${words[i + 1]}`);
    }

    return {
      unigrams: words,
      bigrams: bigrams
    };
  }

  /**
   * Create weighted TF-IDF vector with domain-specific term weighting
   * @param {Object} tokens - Tokenized text with n-grams
   * @param {Set} vocabulary - All unique terms
   * @returns {Map} - Weighted TF-IDF vector
   */
  createWeightedTFIDFVector(tokens, vocabulary) {
    const vector = new Map();
    const allTokens = [...tokens.unigrams, ...tokens.bigrams];
    const tokenCount = allTokens.length;

    // Calculate term frequency
    const termFreq = new Map();
    allTokens.forEach(token => {
      termFreq.set(token, (termFreq.get(token) || 0) + 1);
    });

    // Calculate weighted TF-IDF
    vocabulary.forEach(term => {
      const tf = termFreq.get(term) || 0;
      
      if (tf === 0) {
        vector.set(term, 0);
        return;
      }

      // Log-normalized TF
      const normalizedTF = 1 + Math.log(tf);

      // Apply domain-specific weighting
      const weight = this.getTermWeight(term);

      // Final score = TF * weight
      vector.set(term, normalizedTF * weight);
    });

    return vector;
  }

  /**
   * Get domain-specific weight for a term
   * @param {string} term - Term to weight
   * @returns {number} - Weight multiplier (0.5 - 2.0)
   */
  getTermWeight(term) {
    let weight = 1.0;

    // Boost important patent keywords
    if (this.patentKeywords.has(term)) {
      weight *= 1.3;
    }

    // Boost technical terms
    if (this.isTechnicalTerm(term)) {
      weight *= 1.5;
    }

    // Boost compound terms (bigrams) as they carry more context
    if (term.includes('_')) {
      weight *= 1.4;
    }

    // Boost longer terms (more specific)
    if (term.length > 8) {
      weight *= 1.2;
    }

    // Penalize very common short terms
    if (term.length <= 3 && !this.patentKeywords.has(term)) {
      weight *= 0.7;
    }

    return weight;
  }

  /**
   * Check if a term is technical/domain-specific
   * @param {string} term - Term to check
   * @returns {boolean} - True if technical term
   */
  isTechnicalTerm(term) {
    // Check for technical prefixes
    for (const prefix of this.technicalTermPrefixes) {
      if (term.startsWith(prefix)) {
        return true;
      }
    }

    // Check for technical patterns
    // Contains numbers (e.g., "processor8", "module1")
    if (/\d/.test(term)) {
      return true;
    }

    // Hyphenated compound terms
    if (term.includes('-') && term.length > 5) {
      return true;
    }

    // Mixed case preserved technical terms
    if (/[A-Z]/.test(term) && /[a-z]/.test(term)) {
      return true;
    }

    return false;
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
   * Calculate semantic overlap between two texts
   * Returns terms that appear in both texts with their importance
   * @param {string} text1 - First text
   * @param {string} text2 - Second text
   * @returns {Array} - Array of {term, importance} objects
   */
  findSemanticOverlap(text1, text2) {
    const tokens1 = this.tokenizeWithNgrams(text1);
    const tokens2 = this.tokenizeWithNgrams(text2);

    const terms1 = new Set([...tokens1.unigrams, ...tokens1.bigrams]);
    const terms2 = new Set([...tokens2.unigrams, ...tokens2.bigrams]);

    const overlappingTerms = [];

    terms1.forEach(term => {
      if (terms2.has(term)) {
        overlappingTerms.push({
          term: term.replace(/_/g, ' '), // Convert bigrams back to readable format
          importance: this.getTermWeight(term),
          isTechnical: this.isTechnicalTerm(term)
        });
      }
    });

    // Sort by importance
    overlappingTerms.sort((a, b) => b.importance - a.importance);

    return overlappingTerms;
  }
}

export const enhancedSimilarityService = new EnhancedSimilarityService();
