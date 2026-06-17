/**
 * DiagnosticService - Debug Phase 1 implementation
 * Identifies why similarity scores decreased
 */
import { enhancedSimilarityService } from './enhancedSimilarityService.js';

export class DiagnosticService {
  /**
   * Compare old TF-IDF vs new enhanced similarity
   * @param {string} text1 - First text
   * @param {string} text2 - Second text
   * @returns {Object} - Diagnostic information
   */
  compareAlgorithms(text1, text2) {
    console.log('\n========== SIMILARITY DIAGNOSTIC ==========');
    
    // Old TF-IDF approach
    const oldScore = this.calculateOldTFIDF(text1, text2);
    
    // New enhanced approach
    const newScore = enhancedSimilarityService.calculateEnhancedSimilarity(text1, text2);
    
    // Token analysis
    const tokens1 = this.tokenizeOld(text1);
    const tokens2 = this.tokenizeOld(text2);
    const commonTerms = tokens1.filter(t => tokens2.includes(t));
    
    const enhancedTokens1 = enhancedSimilarityService.tokenizeWithNgrams(text1);
    const enhancedTokens2 = enhancedSimilarityService.tokenizeWithNgrams(text2);
    const commonUnigrams = enhancedTokens1.unigrams.filter(t => enhancedTokens2.unigrams.includes(t));
    const commonBigrams = enhancedTokens1.bigrams.filter(t => enhancedTokens2.bigrams.includes(t));
    
    const results = {
      oldScore: Math.round(oldScore),
      newScore: Math.round(newScore),
      difference: Math.round(newScore - oldScore),
      
      oldApproach: {
        tokens1Count: tokens1.length,
        tokens2Count: tokens2.length,
        commonTerms: commonTerms.length,
        vocabulary: new Set([...tokens1, ...tokens2]).size,
        overlapPercent: Math.round((commonTerms.length / Math.min(tokens1.length, tokens2.length)) * 100)
      },
      
      newApproach: {
        unigrams1: enhancedTokens1.unigrams.length,
        unigrams2: enhancedTokens2.unigrams.length,
        bigrams1: enhancedTokens1.bigrams.length,
        bigrams2: enhancedTokens2.bigrams.length,
        commonUnigrams: commonUnigrams.length,
        commonBigrams: commonBigrams.length,
        totalVocabulary: new Set([
          ...enhancedTokens1.unigrams, 
          ...enhancedTokens1.bigrams,
          ...enhancedTokens2.unigrams,
          ...enhancedTokens2.bigrams
        ]).size
      },
      
      analysis: this.analyzeResults(oldScore, newScore, commonTerms.length, commonUnigrams.length, commonBigrams.length)
    };
    
    this.printDiagnostic(results);
    return results;
  }
  
  /**
   * Analyze why scores differ
   */
  analyzeResults(oldScore, newScore, oldCommon, newCommon, bigrams) {
    const issues = [];
    
    if (newScore < oldScore) {
      issues.push('⚠️  NEW SCORE LOWER than old score');
      
      if (bigrams === 0) {
        issues.push('❌ NO BIGRAM MATCHES - Bigrams too specific, increasing vocabulary without matches');
      }
      
      if (newCommon < oldCommon) {
        issues.push('❌ FEWER COMMON TERMS - Enhanced tokenization filtering out matches');
      }
    }
    
    return issues;
  }
  
  /**
   * Print diagnostic report
   */
  printDiagnostic(results) {
    console.log('\n📊 SCORE COMPARISON:');
    console.log(`  Old TF-IDF: ${results.oldScore}%`);
    console.log(`  New Enhanced: ${results.newScore}%`);
    console.log(`  Difference: ${results.difference > 0 ? '+' : ''}${results.difference}%`);
    
    console.log('\n📝 OLD APPROACH:');
    console.log(`  Tokens: ${results.oldApproach.tokens1Count} vs ${results.oldApproach.tokens2Count}`);
    console.log(`  Common terms: ${results.oldApproach.commonTerms}`);
    console.log(`  Vocabulary size: ${results.oldApproach.vocabulary}`);
    console.log(`  Overlap: ${results.oldApproach.overlapPercent}%`);
    
    console.log('\n📝 NEW APPROACH:');
    console.log(`  Unigrams: ${results.newApproach.unigrams1} vs ${results.newApproach.unigrams2}`);
    console.log(`  Bigrams: ${results.newApproach.bigrams1} vs ${results.newApproach.bigrams2}`);
    console.log(`  Common unigrams: ${results.newApproach.commonUnigrams}`);
    console.log(`  Common bigrams: ${results.newApproach.commonBigrams}`);
    console.log(`  Total vocabulary: ${results.newApproach.totalVocabulary}`);
    
    if (results.analysis.length > 0) {
      console.log('\n🚨 ISSUES DETECTED:');
      results.analysis.forEach(issue => console.log(`  ${issue}`));
    }
    
    console.log('\n==========================================\n');
  }
  
  /**
   * Old TF-IDF calculation (original implementation)
   */
  calculateOldTFIDF(text1, text2) {
    if (!text1 || !text2) return 0;
    
    const tokens1 = this.tokenizeOld(text1);
    const tokens2 = this.tokenizeOld(text2);
    
    const allTerms = new Set([...tokens1, ...tokens2]);
    
    const vector1 = this.createOldTFIDFVector(tokens1, allTerms);
    const vector2 = this.createOldTFIDFVector(tokens2, allTerms);
    
    const similarity = this.cosineSimilarity(vector1, vector2);
    
    return Math.max(0, Math.min(100, similarity * 100));
  }
  
  /**
   * Old tokenization
   */
  tokenizeOld(text) {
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
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(token => token.length > 2 && !stopWords.has(token));
  }
  
  /**
   * Old TF-IDF vector
   */
  createOldTFIDFVector(tokens, vocabulary) {
    const vector = new Map();
    const tokenCount = tokens.length;
    
    const termFreq = new Map();
    tokens.forEach(token => {
      termFreq.set(token, (termFreq.get(token) || 0) + 1);
    });
    
    vocabulary.forEach(term => {
      const tf = termFreq.get(term) || 0;
      const normalizedTF = tf > 0 ? 1 + Math.log(tf) : 0;
      vector.set(term, normalizedTF);
    });
    
    return vector;
  }
  
  /**
   * Cosine similarity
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
   * Diagnose patent enrichment
   */
  diagnoseEnrichment(originalPatent, enrichedPatent) {
    console.log('\n========== ENRICHMENT DIAGNOSTIC ==========');
    console.log(`\n📋 Patent: ${enrichedPatent.patentNumber}`);
    console.log(`\n✅ Original data:`);
    console.log(`  Abstract length: ${(originalPatent.abstract || '').length} chars`);
    console.log(`  Has claims: ${!!originalPatent.claims}`);
    console.log(`  Has CPC: ${!!originalPatent.cpcCodes}`);
    
    console.log(`\n✅ Enriched data:`);
    console.log(`  Claims extracted: ${(enrichedPatent.claims || []).length}`);
    console.log(`  CPC codes: ${(enrichedPatent.cpcCodes || []).length}`);
    console.log(`  Citations: ${(enrichedPatent.citations?.backward || []).length} backward`);
    
    if ((enrichedPatent.claims || []).length === 0) {
      console.log('\n❌ CRITICAL: No claims extracted!');
      console.log('   Falling back to abstract comparison');
    }
    
    if ((enrichedPatent.cpcCodes || []).length === 0) {
      console.log('\n⚠️  WARNING: No CPC codes extracted');
      console.log('   20% of similarity score will be 0');
    }
    
    console.log('\n==========================================\n');
    
    return {
      claimsExtracted: (enrichedPatent.claims || []).length,
      cpcExtracted: (enrichedPatent.cpcCodes || []).length,
      hasIssues: (enrichedPatent.claims || []).length === 0 || (enrichedPatent.cpcCodes || []).length === 0
    };
  }
}

export const diagnosticService = new DiagnosticService();
