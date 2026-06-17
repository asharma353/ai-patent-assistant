import { TavilyClient } from 'tavily';
import dotenv from 'dotenv';
import { keywordExtractionService } from './keywordExtractionService.js';

dotenv.config();

/**
 * TavilyService - Interface for searching US patents using Tavily API
 */
export class TavilyService {
  constructor() {
    this.client = new TavilyClient({ apiKey: process.env.TAVILY_API_KEY });
    this.keywordExtractor = keywordExtractionService;
  }

  /**
   * Search for US patents using progressive intelligent keyword strategy
   * @param {Array<string>} claims - Patent claims to search for
   * @param {number} limit - Maximum number of results (default: 6)
   * @returns {Promise<Array>} - Array of patent search results
   */
  async searchPatents(claims, limit = 6) {
    try {
      if (!claims || claims.length === 0) {
        throw new Error('No claims provided for patent search');
      }

      console.log('🔍 Searching via Tavily with intelligent progressive keywords...');

      // Extract intelligent keywords
      const extractedData = this.keywordExtractor.extractKeywords(claims, {
        maxKeywords: 12,
        includeIndependent: true,
        includeDependent: true,
        includePhrases: true,
      });

      // Log extraction quality
      const quality = this.keywordExtractor.analyzeExtractionQuality(extractedData);
      console.log(`📊 Keyword Extraction Quality: ${quality.quality.toUpperCase()}`);
      console.log(`   Technical terms: ${extractedData.technicalTerms.slice(0, 5).join(', ')}`);
      console.log(`   Key phrases: ${extractedData.phrases.slice(0, 3).join(' | ')}`);

      // Create progressive search queries
      const searchQueries = this.createProgressiveQueries(extractedData);

      // Execute progressive search via Tavily
      const patents = await this.executeProgressiveSearch(searchQueries, limit);

      console.log(`✅ Found ${patents.length} unique patents via Tavily progressive search`);
      
      return patents;
    } catch (error) {
      console.error('Tavily patent search error:', error);
      throw new Error(`Failed to search patents: ${error.message}`);
    }
  }

  /**
   * Create progressive search queries from broad to specific
   * @param {Object} extractedData - Extracted keywords and phrases
   * @returns {Array<Object>} - Array of query objects with priority
   */
  createProgressiveQueries(extractedData) {
    const { keywords, phrases, technicalTerms } = extractedData;
    const queries = [];

    // Query 1: Main technical phrase (most specific)
    if (phrases.length >= 1) {
      queries.push({
        query: `US patent "${phrases[0]}"`,
        priority: 1,
        description: 'Main technical phrase',
        expectedResults: 3,
      });
    }

    // Query 2: Top 2 technical terms (balanced)
    if (technicalTerms.length >= 2) {
      queries.push({
        query: `US patent ${technicalTerms.slice(0, 2).join(' ')}`,
        priority: 2,
        description: 'Top technical terms',
        expectedResults: 4,
      });
    }

    // Query 3: Mixed keywords (broader)
    if (keywords.length >= 4) {
      queries.push({
        query: `US patent ${keywords.slice(0, 4).join(' ')}`,
        priority: 3,
        description: 'Top keywords',
        expectedResults: 5,
      });
    }

    // Fallback: Basic query if no queries generated
    if (queries.length === 0) {
      queries.push({
        query: `US patent ${keywords.slice(0, 5).join(' ')}`,
        priority: 4,
        description: 'Fallback keywords',
        expectedResults: 10,
      });
    }

    console.log(`   📋 Created ${queries.length} progressive search queries`);
    return queries;
  }

  /**
   * Execute progressive search with multiple query strategies via Tavily
   * @param {Array<Object>} queries - Query objects
   * @param {number} targetLimit - Target number of unique results
   * @returns {Promise<Array<Object>>} - Combined unique patents
   */
  async executeProgressiveSearch(queries, targetLimit = 10) {
    const allPatents = new Map(); // Use Map to deduplicate by patent number

    for (const queryObj of queries) {
      // Stop if we have enough results
      if (allPatents.size >= targetLimit) {
        console.log(`   ✅ Reached target of ${targetLimit} patents, stopping search`);
        break;
      }

      console.log(`   🔎 Query ${queryObj.priority}: ${queryObj.description}`);
      console.log(`      "${queryObj.query}"`);

      try {
        // Search via Tavily
        const response = await this.client.search(queryObj.query, {
          searchDepth: 'advanced',
          maxResults: queryObj.expectedResults,
          includeDomains: [
            'patents.google.com',
            'uspto.gov',
            'patft.uspto.gov',
            'appft.uspto.gov'
          ],
          includeAnswer: false,
          includeRawContent: false,
        });

        const patents = this.extractPatentDetails(response.results || []);

        // Add new unique patents
        let newCount = 0;
        patents.forEach(patent => {
          if (patent.patentNumber && !allPatents.has(patent.patentNumber)) {
            allPatents.set(patent.patentNumber, patent);
            newCount++;
          }
        });

        console.log(`      ✅ Found ${patents.length} patents (${newCount} new, ${allPatents.size} total)`);

      } catch (error) {
        console.warn(`      ⚠️  Query failed: ${error.message}`);
        // Continue to next query
      }
    }

    return Array.from(allPatents.values());
  }

  /**
   * Construct optimized search query from patent claims using intelligent keyword extraction
   * @param {Array<string>} claims - Array of patent claims
   * @returns {string} - Formatted search query
   */
  constructSearchQuery(claims) {
    // Use intelligent keyword extraction service
    const extractedData = this.keywordExtractor.extractKeywords(claims, {
      maxKeywords: 12,
      includeIndependent: true,
      includeDependent: true,
      includePhrases: true,
    });

    // Generate optimized search query
    const query = this.keywordExtractor.generateSearchQuery(extractedData, {
      usePatentPrefix: true,
      maxLength: 120,
      prioritizePhrases: true,
    });

    // Log extraction quality for debugging
    const quality = this.keywordExtractor.analyzeExtractionQuality(extractedData);
    console.log(`📊 Keyword Extraction Quality: ${quality.quality.toUpperCase()}`);
    console.log(`   Technical terms: ${extractedData.technicalTerms.slice(0, 5).join(', ')}`);
    console.log(`   Key phrases: ${extractedData.phrases.slice(0, 3).join(' | ')}`);

    return query;
  }

  /**
   * Extract patent details from Tavily search results
   * @param {Array} results - Raw Tavily search results
   * @returns {Array} - Formatted patent objects
   */
  extractPatentDetails(results) {
    return results.map(result => {
      const patentNumber = this.extractPatentNumber(result.url, result.title);
      const cleanedTitle = this.cleanTitle(result.title);
      
      // DEBUG: Log extraction to diagnose truncation
      if (patentNumber && patentNumber.length < 10) {
        console.warn(`⚠️  Possibly truncated patent number: ${patentNumber}`);
        console.warn(`   URL: ${result.url}`);
        console.warn(`   Title: ${result.title}`);
      }
      
      const patent = {
        patentNumber: patentNumber,
        title: cleanedTitle,
        abstract: result.content || '',
        url: result.url,
        score: result.score || 0,
        rawContent: result.content || '',
      };
      
      // Enhanced: If patent number is missing or looks truncated, mark for title-based lookup
      if (!patentNumber || patentNumber.length < 10) {
        console.warn(`  ⚠️  Will use title-based fallback: "${cleanedTitle.substring(0, 50)}..."`);
        patent.needsTitleFallback = true;
      }
      
      return patent;
    }).filter(patent => 
      // Accept if we have a patent number OR if we have both title and URL for fallback
      patent.patentNumber || (patent.title && patent.url)
    );
  }

  /**
   * Extract patent number from URL or title
   * @param {string} url - Patent URL
   * @param {string} title - Patent title
   * @returns {string|null} - Patent number or null
   */
  extractPatentNumber(url, title) {
    // Try to extract from URL first
    // Google Patents: patents.google.com/patent/US1234567A1 or US20090293456A1
    // USPTO: patft.uspto.gov/netacgi/nph-Parser?patentnumber=1234567
    
    // FIXED: Capture full patent numbers (applications have 11 digits, grants have 7-8)
    const urlPatterns = [
      /patent\/([A-Z]{2}\d{7,11}[A-Z]\d?)/i,  // patent/US20090293456A1 or US8862277B2
      /patent\/([A-Z]{2}\d{7,11})/i,           // patent/US20090293456 or US8862277
      /US(\d{11}[A-Z]\d?)/i,                   // US20090293456A1 (applications)
      /US(\d{7,8}[A-Z]\d?)/i,                  // US8862277B2 (granted)
      /US(\d{11})/i,                           // US20090293456 (applications without kind)
      /US(\d{7,8})/i,                          // US8862277 (granted without kind)
      /patentnumber=(\d{7,11})/i,              // patentnumber=1234567
    ];

    for (const pattern of urlPatterns) {
      const match = url.match(pattern);
      if (match) {
        const number = match[1];
        return number.startsWith('US') ? number : `US${number}`;
      }
    }

    // Try to extract from title
    const titleMatch = title.match(/US\s*(\d{7,11}[A-Z]\d?)/i);
    if (titleMatch) {
      return `US${titleMatch[1]}`;
    }

    return null;
  }

  /**
   * Clean patent title by removing patent number prefix
   * @param {string} title - Raw title
   * @returns {string} - Cleaned title
   */
  cleanTitle(title) {
    // Remove patent number prefix if present
    return title
      .replace(/^US\s*\d{7,8}[A-Z]?\d?\s*[-:]\s*/i, '')
      .replace(/^Patent\s*US\s*\d+\s*[-:]\s*/i, '')
      .trim();
  }

  /**
   * Fetch additional details for a specific patent (if needed)
   * @param {string} patentNumber - Patent number (e.g., US1234567)
   * @returns {Promise<Object>} - Detailed patent information
   */
  async fetchPatentDetails(patentNumber) {
    try {
      const response = await this.client.search(`${patentNumber} patent claims abstract`, {
        searchDepth: 'advanced',
        maxResults: 3,
        includeDomains: ['patents.google.com', 'uspto.gov'],
      });

      if (response.results && response.results.length > 0) {
        const result = response.results[0];
        return {
          patentNumber,
          title: this.cleanTitle(result.title),
          abstract: result.content || '',
          url: result.url,
          fullContent: result.content || '',
        };
      }

      return null;
    } catch (error) {
      console.error(`Error fetching details for ${patentNumber}:`, error);
      return null;
    }
  }
}

export const tavilyService = new TavilyService();
