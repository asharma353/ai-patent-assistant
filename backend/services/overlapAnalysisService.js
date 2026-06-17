import { v4 as uuidv4 } from 'uuid';
import { claimAnalysisService } from './claimAnalysisService.js';
import { semanticSimilarityService } from './semanticSimilarityService.js';

/**
 * OverlapAnalysisService - Detects overlapping text between patent draft and prior art
 * Uses SEMANTIC SIMILARITY (primary) with n-gram fallback
 * Enhanced with claim-level qualitative analysis
 */
export class OverlapAnalysisService {
  constructor() {
    // Minimum word count for an overlap to be considered significant
    // LOWERED to 3 for more sensitive detection (was 5)
    this.MIN_OVERLAP_WORDS = 3;
    // N-gram sizes to check (words) - added smaller sizes for better detection
    this.NGRAM_SIZES = [3, 5, 7, 10, 15];
  }

  /**
   * Analyze overlaps between draft patent and similar patents
   * @param {Object} patentData - User's patent draft
   * @param {Array<Object>} similarPatents - Array of similar patents from search
   * @returns {Promise<Object>} - Overlap analysis results
   */
  async analyzeOverlaps(patentData, similarPatents) {
    // Validate inputs
    if (!patentData || !similarPatents || similarPatents.length === 0) {
      return {
        overlaps: [],
        stats: {
          totalOverlaps: 0,
          averageOverlapScore: 0,
          sectionsAffected: [],
          highSeverityCount: 0,
          mediumSeverityCount: 0,
          lowSeverityCount: 0,
        },
      };
    }

    // Validate patent data has content to inspect
    const hasClaims = patentData.claims && patentData.claims.length > 0;
    const hasAbstract = patentData.abstract && patentData.abstract.length > 20;
    const hasSummary = patentData.summary && patentData.summary.length > 20;

    if (!hasClaims && !hasAbstract && !hasSummary) {
      console.warn('⚠️  Patent draft has insufficient content for overlap analysis');
      return {
        overlaps: [],
        stats: {
          totalOverlaps: 0,
          averageOverlapScore: 0,
          sectionsAffected: [],
          highSeverityCount: 0,
          mediumSeverityCount: 0,
          lowSeverityCount: 0,
        },
        warning: 'Patent draft needs claims, abstract, or summary to analyze overlaps'
      };
    }

    // Validate similar patents have content to compare against
    const validPatents = similarPatents.filter(p => 
      (p.abstract && p.abstract.length > 20) || 
      (p.title && p.title.length > 10)
    );

    if (validPatents.length === 0) {
      console.warn('⚠️  Similar patents have no content to compare against');
      return {
        overlaps: [],
        stats: {
          totalOverlaps: 0,
          averageOverlapScore: 0,
          sectionsAffected: [],
          highSeverityCount: 0,
          mediumSeverityCount: 0,
          lowSeverityCount: 0,
        },
        warning: 'Similar patents need abstracts or titles to analyze overlaps'
      };
    }

    console.log(`📊 Inspecting overlap between:`);
    console.log(`   📝 Your Draft: ${hasClaims ? patentData.claims.length + ' claims' : 'no claims'}, ${hasAbstract ? 'abstract' : 'no abstract'}, ${hasSummary ? 'summary' : 'no summary'}`);
    console.log(`   📚 Prior Art: ${validPatents.length} patents with content`);
    
    // Count how many prior patents have claims data
    const priorWithClaims = validPatents.filter(p => p.claims && p.claims.length > 0).length;
    if (hasClaims && priorWithClaims > 0) {
      console.log(`   🎯 Claims comparison: Your claims vs ${priorWithClaims} prior patents (abstract + title + claims)`);
    } else if (hasClaims) {
      console.log(`   ⚠️  Claims comparison: Your claims vs ${validPatents.length} prior patents (abstract + title only - no prior claims data)`);
    }
    
    console.log(`Analyzing overlaps for ${validPatents.length} prior art patents...`);

    const overlaps = [];

    // Sections to check for overlaps
    const sectionsToCheck = [
      { key: 'claims', text: this.formatClaims(patentData.claims) },
      { key: 'abstract', text: patentData.abstract || '' },
      { key: 'summary', text: patentData.summary || '' },
      { key: 'detailedDescription', text: patentData.detailedDescription || '' },
    ];

    // Check each section against each valid similar patent (ASYNC)
    for (const section of sectionsToCheck) {
      if (!section.text) continue;

      for (const priorArt of validPatents) {
        // Check against prior art abstract (main source of comparison)
        if (priorArt.abstract && priorArt.abstract.length > 20) {
          const sectionOverlaps = await this.findOverlapsInText(
            section.text,
            priorArt.abstract,
            section.key,
            {
              patentNumber: priorArt.patentNumber,
              title: priorArt.title,
              url: priorArt.url,
            },
            'abstract'
          );
          overlaps.push(...sectionOverlaps);
        }

        // For claims section: check against ALL three sources (abstract, title, claims)
        // Max overlap will be selected during deduplication
        if (section.key === 'claims') {
          // Check against prior art title for key concept overlap
          if (priorArt.title && priorArt.title.length > 10) {
            const titleOverlaps = await this.findOverlapsInText(
              section.text,
              priorArt.title,
              section.key,
              {
                patentNumber: priorArt.patentNumber,
                title: priorArt.title,
                url: priorArt.url,
              },
              'title'
            );
            overlaps.push(...titleOverlaps);
          }

          // Check against prior art claims (if available from enrichment)
          if (priorArt.claims && priorArt.claims.length > 0) {
            const priorArtClaimsText = this.formatClaims(priorArt.claims);
            if (priorArtClaimsText.length > 20) {
              const claimsOverlaps = await this.findOverlapsInText(
                section.text,
                priorArtClaimsText,
                section.key,
                {
                  patentNumber: priorArt.patentNumber,
                  title: priorArt.title,
                  url: priorArt.url,
                },
                'claims'
              );
              overlaps.push(...claimsOverlaps);
            }
          }
        }
      }
    }

    // Remove duplicate overlaps and sort by severity
    // Consolidates by MAX score when same draft segment matches multiple prior art sources
    const totalOverlaps = overlaps.length;
    const uniqueOverlaps = this.deduplicateOverlaps(overlaps);
    const sortedOverlaps = uniqueOverlaps.sort((a, b) => b.overlapScore - a.overlapScore);

    // Calculate statistics
    const stats = this.calculateStats(sortedOverlaps);

    if (totalOverlaps > sortedOverlaps.length) {
      console.log(`📊 Consolidated ${totalOverlaps} overlaps → ${sortedOverlaps.length} unique (kept MAX score per draft segment)`);
    }
    console.log(`Found ${sortedOverlaps.length} overlaps. Severity: High=${stats.highSeverityCount}, Medium=${stats.mediumSeverityCount}, Low=${stats.lowSeverityCount}`);

    // Enhanced: Add claim-level qualitative analysis
    let claimLevelAnalysis = null;
    if (patentData.claims && patentData.claims.length > 0) {
      console.log('Performing claim-level qualitative analysis...');
      const claimStructure = claimAnalysisService.parseClaimStructure(patentData.claims);
      claimLevelAnalysis = await claimAnalysisService.analyzeClaimSimilarity(
        claimStructure,
        similarPatents
      );
      console.log(`Claim analysis complete: ${claimLevelAnalysis.independentClaimAnalysis.length} independent, ${claimLevelAnalysis.dependentClaimAnalysis.length} dependent claims analyzed`);
    }

    return {
      overlaps: sortedOverlaps,
      stats,
      claimAnalysis: claimLevelAnalysis, // NEW: Claim-level analysis
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Format claims array into a single text string
   * @param {Array<string>} claims - Array of claim strings
   * @returns {string} - Formatted claims text
   */
  formatClaims(claims) {
    if (!claims || claims.length === 0) return '';
    return claims.map((claim, idx) => `Claim ${idx + 1}: ${claim}`).join('\n');
  }

  /**
   * Find semantic overlaps by comparing sentences using AI embeddings
   * Detects conceptually similar passages even if wording differs
   * @param {string} draftText - Text from patent draft
   * @param {string} priorArtText - Text from prior art patent
   * @param {string} sectionKey - Section identifier
   * @param {Object} priorArtSource - Source information
   * @param {string} priorArtSourceType - Type of prior art text
   * @returns {Promise<Array<Object>>} - Array of semantic overlap objects
   */
  async findSemanticOverlaps(draftText, priorArtText, sectionKey, priorArtSource, priorArtSourceType) {
    const overlaps = [];
    const SIMILARITY_THRESHOLD = 0.70; // 70% semantic similarity threshold
    
    // Split into sentences
    const draftSentences = this.splitIntoSentences(draftText);
    const priorArtSentences = this.splitIntoSentences(priorArtText);
    
    console.log(`  🔍 Semantic analysis [${sectionKey}]: ${draftSentences.length} draft sentences vs ${priorArtSentences.length} prior art sentences`);
    
    // Compare each draft sentence to all prior art sentences
    for (let i = 0; i < draftSentences.length; i++) {
      const draftSentence = draftSentences[i];
      const draftWords = draftSentence.split(/\s+/).length;
      
      // Skip very short sentences (< 5 words)
      if (draftWords < 5) continue;
      
      for (let j = 0; j < priorArtSentences.length; j++) {
        const priorSentence = priorArtSentences[j];
        const priorWords = priorSentence.split(/\s+/).length;
        
        // Skip very short sentences
        if (priorWords < 5) continue;
        
        try {
          // Get semantic similarity score using BERT embeddings
          const similarity = await semanticSimilarityService.computeSimilarityWithBERT(
            draftSentence,
            priorSentence
          );
          
          // If similarity exceeds threshold, it's an overlap
          if (similarity >= SIMILARITY_THRESHOLD) {
            const overlapLength = Math.min(draftWords, priorWords);
            const totalDraftWords = draftText.split(/\s+/).length;
            
            // Calculate score based on similarity and length
            const baseScore = Math.round(similarity * 100); // 70-100%
            const overlapScore = this.calculateOverlapScore(overlapLength, totalDraftWords, sectionKey);
            
            console.log(`  ✨ Semantic match [${sectionKey}]: ${Math.round(similarity * 100)}% similarity (${overlapLength} words)`);
            
            overlaps.push({
              id: uuidv4(),
              draftSection: sectionKey,
              draftText: draftSentence.trim(),
              draftPosition: { start: i, end: i },
              priorArtText: priorSentence.trim(),
              priorArtSource: {
                ...priorArtSource,
                sourceType: priorArtSourceType
              },
              overlapScore,
              semanticSimilarity: Math.round(similarity * 100),
              matchType: 'semantic',
              overlapLength,
              severity: this.getSeverity(overlapScore)
            });
          }
        } catch (error) {
          // API failure - will fall back to n-gram
          throw error;
        }
      }
    }
    
    return overlaps;
  }

  /**
   * Split text into sentences for semantic comparison
   * @param {string} text - Input text
   * @returns {Array<string>} - Array of sentences
   */
  splitIntoSentences(text) {
    // Split on periods, exclamation marks, question marks followed by space or end
    // Keep the punctuation with the sentence
    return text
      .split(/(?<=[.!?])\s+/)
      .filter(s => s.trim().length > 0)
      .map(s => s.trim());
  }

  /**
   * Find overlapping text segments between draft text and prior art text
   * PRIMARY: Uses semantic similarity to find conceptually similar passages
   * FALLBACK: N-gram matching if API unavailable
   * @param {string} draftText - Text from patent draft
   * @param {string} priorArtText - Text from prior art patent
   * @param {string} sectionKey - Section identifier (claims, abstract, etc.)
   * @param {Object} priorArtSource - Source information
   * @param {string} priorArtSourceType - Type of prior art text (abstract, title)
   * @returns {Promise<Array<Object>>} - Array of overlap objects
   */
  async findOverlapsInText(draftText, priorArtText, sectionKey, priorArtSource, priorArtSourceType = 'abstract') {
    // Try semantic similarity first (better for detecting conceptual overlaps)
    try {
      const semanticOverlaps = await this.findSemanticOverlaps(
        draftText,
        priorArtText,
        sectionKey,
        priorArtSource,
        priorArtSourceType
      );
      
      if (semanticOverlaps && semanticOverlaps.length > 0) {
        return semanticOverlaps;
      }
    } catch (error) {
      console.warn(`⚠️  Semantic overlap detection failed for ${sectionKey}, falling back to n-gram`);
    }

    // Fallback to n-gram matching
    const overlaps = [];
    const normalizedDraft = this.normalizeText(draftText);
    const normalizedPriorArt = this.normalizeText(priorArtText);
    const draftWords = normalizedDraft.split(/\s+/);
    const priorArtWords = normalizedPriorArt.split(/\s+/);

    // Find overlaps using n-gram matching
    this.NGRAM_SIZES.forEach(ngramSize => {
      const ngramOverlaps = this.findNgramOverlaps(
        draftWords,
        priorArtWords,
        ngramSize,
        draftText,
        priorArtText,
        sectionKey,
        priorArtSource,
        priorArtSourceType
      );
      overlaps.push(...ngramOverlaps);
    });

    return overlaps;
  }

  /**
   * Find n-gram overlaps between two texts
   * @param {Array<string>} draftWords - Draft text words
   * @param {Array<string>} priorArtWords - Prior art text words
   * @param {number} n - N-gram size
   * @param {string} originalDraft - Original draft text
   * @param {string} originalPriorArt - Original prior art text
   * @param {string} sectionKey - Section identifier
   * @param {Object} priorArtSource - Source information
   * @param {string} priorArtSourceType - Type of prior art text
   * @returns {Array<Object>} - Array of overlap objects
   */
  findNgramOverlaps(draftWords, priorArtWords, n, originalDraft, originalPriorArt, sectionKey, priorArtSource, priorArtSourceType) {
    const overlaps = [];
    const draftNgrams = this.generateNgrams(draftWords, n);
    const priorArtNgrams = this.generateNgrams(priorArtWords, n);

    // Create a map for faster lookup
    const priorArtNgramMap = new Map();
    priorArtNgrams.forEach((ngram, index) => {
      const key = ngram.join(' ');
      if (!priorArtNgramMap.has(key)) {
        priorArtNgramMap.set(key, []);
      }
      priorArtNgramMap.get(key).push(index);
    });

    // Find matches
    draftNgrams.forEach((ngram, draftIndex) => {
      const key = ngram.join(' ');
      if (priorArtNgramMap.has(key)) {
        const priorArtIndices = priorArtNgramMap.get(key);
        
        // Get original text segments
        const draftSegment = this.getOriginalTextSegment(originalDraft, draftWords, draftIndex, n);
        const priorArtIndex = priorArtIndices[0]; // Use first match
        const priorArtSegment = this.getOriginalTextSegment(originalPriorArt, priorArtWords, priorArtIndex, n);

        // Calculate overlap score with section-specific penalties
        const overlapScore = this.calculateOverlapScore(n, draftWords.length, sectionKey);

        overlaps.push({
          id: uuidv4(),
          draftSection: sectionKey,
          draftText: draftSegment.text,
          draftPosition: draftSegment.position,
          priorArtText: priorArtSegment.text,
          priorArtSource: {
            ...priorArtSource,
            sourceType: priorArtSourceType,
          },
          overlapLength: n,
          overlapScore,
          severity: this.getSeverity(overlapScore),
          status: 'pending',
          context: this.getContext(originalDraft, draftSegment.position),
        });
      }
    });

    return overlaps;
  }

  /**
   * Find Longest Common Subsequence overlaps
   * @param {Array<string>} draftWords - Draft text words
   * @param {Array<string>} priorArtWords - Prior art text words
   * @param {string} originalDraft - Original draft text
   * @param {string} originalPriorArt - Original prior art text
   * @param {string} sectionKey - Section identifier
   * @param {Object} priorArtSource - Source information
   * @param {string} priorArtSourceType - Type of prior art text
   * @returns {Array<Object>} - Array of overlap objects
   */
  findLCSOverlaps(draftWords, priorArtWords, originalDraft, originalPriorArt, sectionKey, priorArtSource, priorArtSourceType) {
    const overlaps = [];
    
    // Find LCS
    const lcsResult = this.longestCommonSubsequence(draftWords, priorArtWords);
    
    if (lcsResult.length >= this.MIN_OVERLAP_WORDS) {
      // Find positions in original texts
      const draftSegment = this.findSequenceInText(originalDraft, lcsResult);
      const priorArtSegment = this.findSequenceInText(originalPriorArt, lcsResult);

      if (draftSegment && priorArtSegment) {
        const overlapScore = this.calculateOverlapScore(lcsResult.length, draftWords.length, sectionKey);

        overlaps.push({
          id: uuidv4(),
          draftSection: sectionKey,
          draftText: draftSegment.text,
          draftPosition: draftSegment.position,
          priorArtText: priorArtSegment.text,
          priorArtSource: {
            ...priorArtSource,
            sourceType: priorArtSourceType,
          },
          overlapLength: lcsResult.length,
          overlapScore,
          severity: this.getSeverity(overlapScore),
          status: 'pending',
          context: this.getContext(originalDraft, draftSegment.position),
          type: 'lcs',
        });
      }
    }

    return overlaps;
  }

  /**
   * Generate n-grams from word array
   * @param {Array<string>} words - Array of words
   * @param {number} n - N-gram size
   * @returns {Array<Array<string>>} - Array of n-grams
   */
  generateNgrams(words, n) {
    const ngrams = [];
    for (let i = 0; i <= words.length - n; i++) {
      ngrams.push(words.slice(i, i + n));
    }
    return ngrams;
  }

  /**
   * Longest Common Subsequence algorithm
   * @param {Array<string>} seq1 - First sequence
   * @param {Array<string>} seq2 - Second sequence
   * @returns {Array<string>} - LCS sequence
   */
  longestCommonSubsequence(seq1, seq2) {
    const m = seq1.length;
    const n = seq2.length;
    const dp = Array(m + 1).fill(null).map(() => Array(n + 1).fill(0));

    // Build DP table
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        if (seq1[i - 1] === seq2[j - 1]) {
          dp[i][j] = dp[i - 1][j - 1] + 1;
        } else {
          dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
        }
      }
    }

    // Backtrack to find LCS
    const lcs = [];
    let i = m, j = n;
    while (i > 0 && j > 0) {
      if (seq1[i - 1] === seq2[j - 1]) {
        lcs.unshift(seq1[i - 1]);
        i--;
        j--;
      } else if (dp[i - 1][j] > dp[i][j - 1]) {
        i--;
      } else {
        j--;
      }
    }

    return lcs;
  }

  /**
   * Get original text segment from word indices
   * ENHANCED: Expands to complete sentence boundaries for better context
   * @param {string} originalText - Original text
   * @param {Array<string>} words - Word array
   * @param {number} startIndex - Start word index
   * @param {number} length - Number of words
   * @returns {Object} - {text, position: {start, end}}
   */
  getOriginalTextSegment(originalText, words, startIndex, length) {
    const segment = words.slice(startIndex, startIndex + length).join(' ');
    
    // Find position in original text (case-insensitive)
    const normalizedOriginal = originalText.toLowerCase();
    const normalizedSegment = segment.toLowerCase();
    const start = normalizedOriginal.indexOf(normalizedSegment);
    
    if (start === -1) {
      // Fallback: return approximate position
      return {
        text: segment,
        position: { start: 0, end: segment.length },
      };
    }

    const end = start + normalizedSegment.length;

    // ENHANCEMENT: Expand to complete sentence boundaries
    const completeSentence = this.expandToCompleteSentence(originalText, start, end);

    return completeSentence;
  }

  /**
   * Find a word sequence in original text
   * ENHANCED: Expands to complete sentence boundaries for better context
   * @param {string} originalText - Original text
   * @param {Array<string>} sequence - Word sequence
   * @returns {Object|null} - {text, position} or null
   */
  findSequenceInText(originalText, sequence) {
    const searchText = sequence.join(' ');
    const normalizedOriginal = originalText.toLowerCase();
    const normalizedSearch = searchText.toLowerCase();
    const start = normalizedOriginal.indexOf(normalizedSearch);

    if (start === -1) return null;

    const end = start + normalizedSearch.length;

    // ENHANCEMENT: Expand to complete sentence boundaries
    const completeSentence = this.expandToCompleteSentence(originalText, start, end);

    return completeSentence;
  }

  /**
   * Calculate overlap score (0-100)
   * @param {number} overlapLength - Length of overlap in words
   * @param {number} totalDraftWords - Total words in draft section
   * @param {string} sectionKey - Section identifier (claims, abstract, etc.)
   * @returns {number} - Overlap score
   */
  calculateOverlapScore(overlapLength, totalDraftWords, sectionKey = '') {
    // GRANULAR SCORING BASED ON OVERLAP LENGTH
    // Give more varied scores based on actual word count
    let baseScore;
    
    if (overlapLength >= 15) {
      baseScore = 50 + ((overlapLength - 15) * 3); // 15+ words: 50-80%
    } else if (overlapLength >= 10) {
      baseScore = 35 + ((overlapLength - 10) * 3); // 10-14 words: 35-50%
    } else if (overlapLength >= 7) {
      baseScore = 25 + ((overlapLength - 7) * 3); // 7-9 words: 25-35%
    } else if (overlapLength >= 5) {
      baseScore = 18 + ((overlapLength - 5) * 3); // 5-6 words: 18-25%
    } else if (overlapLength >= 4) {
      baseScore = 12 + ((overlapLength - 4) * 6); // 4 words: 12-18%
    } else {
      baseScore = 8 + (overlapLength * 1.5); // 3 words: ~12%
    }
    
    // Also factor in percentage of total draft
    const percentage = (overlapLength / totalDraftWords) * 100;
    const percentageScore = Math.min(40, percentage * 3);
    
    // Take the higher of the two
    let score = Math.max(baseScore, percentageScore);

    // Apply 2x multiplier
    let finalScore = Math.round(Math.min(100, score * 2));
    
    // Log scoring details for debugging
    console.log(`  📊 Overlap: ${overlapLength} words [${sectionKey}] → base: ${Math.round(score)}% → final: ${finalScore}%`);

    return finalScore;
  }

  /**
   * Get severity level based on overlap score
   * @param {number} score - Overlap score
   * @returns {string} - 'high', 'medium', or 'low'
   */
  getSeverity(score) {
    if (score >= 70) return 'high';
    if (score >= 50) return 'medium';
    return 'low';
  }

  /**
   * Get surrounding context for an overlap
   * @param {string} originalText - Original text
   * @param {Object} position - {start, end}
   * @returns {string} - Context text
   */
  getContext(originalText, position) {
    const contextRadius = 100; // characters before and after
    const start = Math.max(0, position.start - contextRadius);
    const end = Math.min(originalText.length, position.end + contextRadius);
    
    let context = originalText.substring(start, end);
    if (start > 0) context = '...' + context;
    if (end < originalText.length) context = context + '...';

    return context;
  }

  /**
   * Normalize text for comparison
   * @param {string} text - Input text
   * @returns {string} - Normalized text
   */
  normalizeText(text) {
    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ') // Remove punctuation
      .replace(/\s+/g, ' ') // Normalize whitespace
      .trim();
  }

  /**
   * Find sentence boundaries around a position in text
   * Handles patent-specific formatting (claims, numbered lists, semicolons)
   * @param {string} text - Full text
   * @param {number} startPos - Start position of fragment
   * @param {number} endPos - End position of fragment
   * @returns {Object} - {start, end} positions of complete sentence
   */
  findSentenceBoundaries(text, startPos, endPos) {
    // Patent-specific sentence terminators
    const sentenceEnders = ['.', '!', '?', ';'];
    
    // Common abbreviations in patents that should NOT end a sentence
    const abbreviations = ['dr', 'mr', 'mrs', 'ms', 'inc', 'corp', 'ltd', 'co', 'etc', 'e.g', 'i.e', 'fig', 'no', 'vol'];
    
    // Find sentence start by searching backwards
    let sentenceStart = startPos;
    for (let i = startPos - 1; i >= 0; i--) {
      const char = text[i];
      const prevChar = i > 0 ? text[i - 1] : '';
      
      // Check if we found a sentence terminator
      if (sentenceEnders.includes(char)) {
        // Check if this is an abbreviation
        const wordBefore = text.substring(Math.max(0, i - 10), i).toLowerCase().trim().split(/\s+/).pop();
        if (abbreviations.some(abbr => wordBefore.endsWith(abbr))) {
          continue; // This is an abbreviation, not a sentence end
        }
        
        // Check for numbered list (e.g., "1. ", "2. ")
        const afterPeriod = text.substring(i + 1, i + 3);
        if (/^\s+\d/.test(text.substring(Math.max(0, i - 3), i + 1))) {
          continue; // This is a numbered list
        }
        
        // Found actual sentence boundary
        sentenceStart = i + 1;
        break;
      }
      
      // Stop at start of text
      if (i === 0) {
        sentenceStart = 0;
        break;
      }
    }
    
    // Find sentence end by searching forwards
    let sentenceEnd = endPos;
    for (let i = endPos; i < text.length; i++) {
      const char = text[i];
      
      // Check if we found a sentence terminator
      if (sentenceEnders.includes(char)) {
        // Check if this is an abbreviation
        const wordBefore = text.substring(Math.max(0, i - 10), i).toLowerCase().trim().split(/\s+/).pop();
        if (abbreviations.some(abbr => wordBefore.endsWith(abbr))) {
          continue; // This is an abbreviation, not a sentence end
        }
        
        // Check for numbered list
        const afterTerminator = text.substring(i + 1, Math.min(text.length, i + 4));
        if (/^\s+\d/.test(afterTerminator)) {
          continue; // This leads to a numbered list, keep going
        }
        
        // Found actual sentence boundary - include the terminator
        sentenceEnd = i + 1;
        break;
      }
      
      // Stop at end of text
      if (i === text.length - 1) {
        sentenceEnd = text.length;
        break;
      }
    }
    
    return { start: sentenceStart, end: sentenceEnd };
  }

  /**
   * Expand a text segment to include complete sentence boundaries
   * @param {string} fullText - The complete text
   * @param {number} start - Start position of fragment
   * @param {number} end - End position of fragment
   * @returns {Object} - {text, position: {start, end}}
   */
  expandToCompleteSentence(fullText, start, end) {
    // Find sentence boundaries
    const boundaries = this.findSentenceBoundaries(fullText, start, end);
    
    // Extract the complete sentence
    const sentenceText = fullText.substring(boundaries.start, boundaries.end).trim();
    
    return {
      text: sentenceText,
      position: {
        start: boundaries.start,
        end: boundaries.end,
      },
    };
  }

  /**
   * Consolidate overlaps by keeping MAX score per (draft segment, prior patent) pair
   * Tracks which source (abstract, title, claims) had the highest overlap
   * @param {Array<Object>} overlaps - Array of overlap objects
   * @returns {Array<Object>} - Consolidated overlaps with max scores
   */
  deduplicateOverlaps(overlaps) {
    const groupMap = new Map();

    overlaps.forEach(overlap => {
      // Group key: same draft segment + same prior patent
      const key = `${overlap.draftSection}:${overlap.draftPosition.start}:${overlap.draftPosition.end}:${overlap.priorArtSource.patentNumber}`;
      
      if (!groupMap.has(key)) {
        // First overlap for this group
        groupMap.set(key, overlap);
      } else {
        // Compare with existing - keep the one with HIGHER score (worst case)
        const existing = groupMap.get(key);
        
        if (overlap.overlapScore > existing.overlapScore) {
          // New overlap has higher score - replace
          groupMap.set(key, overlap);
          
          // Log consolidation for claims section (important)
          if (overlap.draftSection === 'claims') {
            console.log(`  📊 Max overlap consolidated: ${existing.overlapScore}% (${existing.priorArtSource.sourceType}) → ${overlap.overlapScore}% (${overlap.priorArtSource.sourceType})`);
          }
        }
      }
    });

    return Array.from(groupMap.values());
  }

  /**
   * Calculate statistics for overlap analysis
   * @param {Array<Object>} overlaps - Array of overlap objects
   * @returns {Object} - Statistics object
   */
  calculateStats(overlaps) {
    if (overlaps.length === 0) {
      return {
        totalOverlaps: 0,
        averageOverlapScore: 0,
        sectionsAffected: [],
        highSeverityCount: 0,
        mediumSeverityCount: 0,
        lowSeverityCount: 0,
      };
    }

    const totalScore = overlaps.reduce((sum, o) => sum + o.overlapScore, 0);
    const sectionsSet = new Set(overlaps.map(o => o.draftSection));
    
    const highSeverityCount = overlaps.filter(o => o.severity === 'high').length;
    const mediumSeverityCount = overlaps.filter(o => o.severity === 'medium').length;
    const lowSeverityCount = overlaps.filter(o => o.severity === 'low').length;

    return {
      totalOverlaps: overlaps.length,
      averageOverlapScore: Math.round(totalScore / overlaps.length),
      sectionsAffected: Array.from(sectionsSet),
      highSeverityCount,
      mediumSeverityCount,
      lowSeverityCount,
    };
  }
}

export const overlapAnalysisService = new OverlapAnalysisService();
