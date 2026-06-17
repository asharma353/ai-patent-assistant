import axios from 'axios';
import { keywordExtractionService } from './keywordExtractionService.js';

/**
 * GooglePatentsSearchService - Direct search using Google Patents
 * Bypasses Tavily to avoid truncated patent numbers and data quality issues
 */
export class GooglePatentsSearchService {
  constructor() {
    this.baseUrl = 'https://patents.google.com';
    this.timeout = 15000;
    this.maxRetries = 2;
  }

  /**
   * Search for patents using intelligent keyword extraction with progressive search
   * @param {Array<string>} claims - Patent claims to search
   * @param {number} limit - Maximum results to return
   * @returns {Promise<Array<Object>>} - Array of patent results
   */
  async searchPatents(claims, limit = 10) {
    try {
      console.log('🔍 Searching Google Patents directly (bypassing Tavily)...');

      // Step 1: Extract intelligent keywords from claims
      const extractedData = keywordExtractionService.extractKeywords(claims, {
        maxKeywords: 12,
        includeIndependent: true,
        includeDependent: true,
        includePhrases: true,
      });

      // Log extraction quality
      const quality = keywordExtractionService.analyzeExtractionQuality(extractedData);
      console.log(`📊 Keyword Extraction Quality: ${quality.quality.toUpperCase()}`);
      console.log(`   Technical terms: ${extractedData.technicalTerms.slice(0, 5).join(', ')}`);
      console.log(`   Key phrases: ${extractedData.phrases.slice(0, 3).join(' | ')}`);

      // Step 2: Create progressive search queries (broad to specific)
      const searchQueries = this.createProgressiveQueries(extractedData);

      // Step 3: Execute progressive search
      const patents = await this.executeProgressiveSearch(searchQueries, limit);

      console.log(`✅ Found ${patents.length} unique patents via progressive search`);

      return patents;
    } catch (error) {
      console.error('❌ Google Patents search error:', error.message);
      throw new Error(`Failed to search Google Patents: ${error.message}`);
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

    // Query 1: Top technical phrases only (most specific, highest relevance)
    if (phrases.length >= 2) {
      const topPhrases = phrases.slice(0, 2).map(p => `"${p}"`).join(' ');
      queries.push({
        query: topPhrases,
        priority: 1,
        description: 'Top technical phrases',
        expectedResults: 5,
      });
    }

    // Query 2: Main phrase + top technical term (balanced)
    if (phrases.length >= 1 && technicalTerms.length >= 1) {
      const mainPhrase = `"${phrases[0]}"`;
      const topTerm = technicalTerms[0];
      queries.push({
        query: `${mainPhrase} ${topTerm}`,
        priority: 2,
        description: 'Main phrase + technical term',
        expectedResults: 5,
      });
    }

    // Query 3: Top 3 technical terms (broader, still relevant)
    if (technicalTerms.length >= 3) {
      const topTerms = technicalTerms.slice(0, 3).join(' ');
      queries.push({
        query: topTerms,
        priority: 3,
        description: 'Top technical terms',
        expectedResults: 5,
      });
    }

    // Query 4: Top 5 keywords without phrases (broadest)
    if (keywords.length >= 5) {
      const topKeywords = keywords.slice(0, 5).join(' ');
      queries.push({
        query: topKeywords,
        priority: 4,
        description: 'Top keywords',
        expectedResults: 5,
      });
    }

    // Fallback: If no queries generated, use all keywords
    if (queries.length === 0) {
      queries.push({
        query: keywords.slice(0, 8).join(' '),
        priority: 5,
        description: 'Fallback keywords',
        expectedResults: 10,
      });
    }

    console.log(`   📋 Created ${queries.length} progressive search queries`);
    return queries;
  }

  /**
   * Execute progressive search with multiple query strategies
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
        const patents = await this.performSearch(queryObj.query, queryObj.expectedResults);

        // Add new unique patents
        let newCount = 0;
        patents.forEach(patent => {
          if (patent.patentNumber && !allPatents.has(patent.patentNumber)) {
            allPatents.set(patent.patentNumber, patent);
            newCount++;
          }
        });

        console.log(`      ✅ Found ${patents.length} patents (${newCount} new, ${allPatents.size} total)`);

        // If this query found good results, we can be less aggressive with next queries
        if (patents.length >= queryObj.expectedResults * 0.5) {
          console.log(`      💡 Good results, continuing to next query`);
        }
      } catch (error) {
        console.warn(`      ⚠️  Query failed: ${error.message}`);
        // Continue to next query
      }
    }

    return Array.from(allPatents.values());
  }

  /**
   * Perform search on Google Patents and extract results
   * @param {string} query - Search query
   * @param {number} limit - Max results
   * @returns {Promise<Array<Object>>} - Patent results
   */
  async performSearch(query, limit = 10) {
    const patents = [];
    let attempt = 0;

    while (attempt <= this.maxRetries) {
      try {
        // Build search URL
        const encodedQuery = encodeURIComponent(query);
        const searchUrl = `${this.baseUrl}/?q=${encodedQuery}&oq=${encodedQuery}&num=${limit}`;

        console.log(`   Fetching: ${searchUrl}`);

        // Fetch search results
        const response = await axios.get(searchUrl, {
          timeout: this.timeout,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
          },
        });

        const html = response.data;

        // Extract patent results from HTML
        const extractedPatents = this.extractPatentsFromSearchResults(html, limit);

        if (extractedPatents.length > 0) {
          return extractedPatents;
        }

        // If no results, retry
        console.warn(`   ⚠️  No patents extracted, attempt ${attempt + 1}/${this.maxRetries + 1}`);
        attempt++;
        
        if (attempt <= this.maxRetries) {
          await this.sleep(1000); // Wait before retry
        }
      } catch (error) {
        console.error(`   ❌ Search attempt ${attempt + 1} failed:`, error.message);
        attempt++;
        
        if (attempt <= this.maxRetries) {
          await this.sleep(1000);
        } else {
          throw error;
        }
      }
    }

    return patents;
  }

  /**
   * Extract patent information from Google Patents search results HTML
   * @param {string} html - Search results HTML
   * @param {number} limit - Max patents to extract
   * @returns {Array<Object>} - Extracted patents
   */
  extractPatentsFromSearchResults(html, limit) {
    const patents = [];

    try {
      // Google Patents search results are in <search-result> elements or <article> tags
      // Each result contains patent number, title, abstract, assignee, etc.

      // Pattern 1: Extract from search result containers
      const resultPattern = /<article[^>]*id="([^"]*)"[^>]*>[\s\S]*?<\/article>/gi;
      let match;
      let count = 0;

      while ((match = resultPattern.exec(html)) !== null && count < limit) {
        const articleHtml = match[0];
        const patent = this.extractPatentFromArticle(articleHtml);
        
        if (patent && patent.patentNumber) {
          patents.push(patent);
          count++;
        }
      }

      // Pattern 2: Fallback - extract from direct links
      if (patents.length === 0) {
        const linkPattern = /\/patent\/([A-Z]{2}\d{7,11}[A-Z]?\d?)\/[^"'\s]*/gi;
        const seen = new Set();
        
        while ((match = linkPattern.exec(html)) !== null && count < limit) {
          const patentNumber = match[1];
          
          if (!seen.has(patentNumber)) {
            seen.add(patentNumber);
            
            // Extract title and abstract for this patent
            const patentInfo = this.extractPatentInfo(html, patentNumber);
            
            patents.push({
              patentNumber: patentNumber,
              title: patentInfo.title || `Patent ${patentNumber}`,
              abstract: patentInfo.abstract || '',
              url: `${this.baseUrl}/patent/${patentNumber}/en`,
              source: 'google_patents_direct',
            });
            
            count++;
          }
        }
      }

      console.log(`   📄 Extracted ${patents.length} patent numbers from search results`);

    } catch (error) {
      console.error('   ❌ Error extracting patents from HTML:', error.message);
    }

    return patents;
  }

  /**
   * Extract patent data from article HTML
   * @param {string} articleHtml - Article HTML
   * @returns {Object|null} - Patent data
   */
  extractPatentFromArticle(articleHtml) {
    try {
      // Extract patent number from article ID or links
      const numberMatch = articleHtml.match(/\/patent\/([A-Z]{2}\d{7,11}[A-Z]?\d?)/i);
      if (!numberMatch) return null;

      const patentNumber = numberMatch[1];

      // Extract title (usually in <span> with specific class or <h3>)
      const titleMatch = articleHtml.match(/<h[23][^>]*>(.*?)<\/h[23]>/i) ||
                        articleHtml.match(/<span[^>]*class="[^"]*title[^"]*"[^>]*>(.*?)<\/span>/i);
      const title = titleMatch ? this.cleanHtmlText(titleMatch[1]) : `Patent ${patentNumber}`;

      // Extract abstract/snippet
      const abstractMatch = articleHtml.match(/<div[^>]*class="[^"]*abstract[^"]*"[^>]*>(.*?)<\/div>/is) ||
                           articleHtml.match(/<span[^>]*class="[^"]*snippet[^"]*"[^>]*>(.*?)<\/span>/is);
      const abstract = abstractMatch ? this.cleanHtmlText(abstractMatch[1]) : '';

      // Extract assignee if available
      const assigneeMatch = articleHtml.match(/<span[^>]*class="[^"]*assignee[^"]*"[^>]*>(.*?)<\/span>/i);
      const assignee = assigneeMatch ? this.cleanHtmlText(assigneeMatch[1]) : '';

      return {
        patentNumber,
        title,
        abstract,
        assignee,
        url: `${this.baseUrl}/patent/${patentNumber}/en`,
        source: 'google_patents_direct',
      };
    } catch (error) {
      console.error('   ⚠️  Error extracting from article:', error.message);
      return null;
    }
  }

  /**
   * Extract patent info for a specific patent number from HTML
   * @param {string} html - Full HTML
   * @param {string} patentNumber - Patent number
   * @returns {Object} - Patent info
   */
  extractPatentInfo(html, patentNumber) {
    try {
      // Find section containing this patent
      const patternStr = new RegExp(`${patentNumber}[\\s\\S]{0,500}`, 'i');
      const section = html.match(patternStr)?.[0] || '';

      // Try to extract title and abstract from nearby text
      const titleMatch = section.match(/<h[23][^>]*>(.*?)<\/h[23]>/i) ||
                        section.match(/<span[^>]*>(.*?)<\/span>/i);
      
      const abstractMatch = section.match(/<div[^>]*>(.*?)<\/div>/is) ||
                           section.match(/<p[^>]*>(.*?)<\/p>/is);

      return {
        title: titleMatch ? this.cleanHtmlText(titleMatch[1]) : '',
        abstract: abstractMatch ? this.cleanHtmlText(abstractMatch[1]) : '',
      };
    } catch (error) {
      return { title: '', abstract: '' };
    }
  }

  /**
   * Clean HTML text (remove tags, decode entities)
   * @param {string} html - HTML text
   * @returns {string} - Clean text
   */
  cleanHtmlText(html) {
    return html
      .replace(/<[^>]*>/g, '') // Remove HTML tags
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ') // Normalize whitespace
      .trim();
  }

  /**
   * Sleep utility
   * @param {number} ms - Milliseconds
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Validate search results quality
   * @param {Array<Object>} patents - Patents array
   * @returns {Object} - Quality metrics
   */
  validateResults(patents) {
    const withTitles = patents.filter(p => p.title && p.title.length > 10).length;
    const withAbstracts = patents.filter(p => p.abstract && p.abstract.length > 50).length;
    const withFullNumbers = patents.filter(p => p.patentNumber && p.patentNumber.length >= 10).length;

    const quality = {
      total: patents.length,
      withTitles,
      withAbstracts,
      withFullNumbers,
      qualityScore: ((withTitles + withAbstracts + withFullNumbers) / (patents.length * 3)) * 100,
    };

    console.log(`   📊 Results Quality: ${Math.round(quality.qualityScore)}%`);
    console.log(`      Patents: ${quality.total}, Full Numbers: ${withFullNumbers}, Titles: ${withTitles}, Abstracts: ${withAbstracts}`);

    return quality;
  }
}

export const googlePatentsSearchService = new GooglePatentsSearchService();
