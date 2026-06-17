import axios from 'axios';

/**
 * GooglePatentsService - Fetch full patent data from Google Patents
 * Provides claims, CPC codes, citations, and full abstracts
 */
export class GooglePatentsService {
  constructor() {
    this.baseUrl = 'https://patents.google.com';
    this.timeout = 10000;
  }

  /**
   * Enrich patent data with full details from Google Patents
   * @param {Array<Object>} patents - Basic patent objects with patentNumber
   * @returns {Promise<Array<Object>>} - Enriched patents with claims, CPC, citations
   */
  async enrichPatentData(patents) {
    console.log(`Enriching ${patents.length} patents with full data...`);
    
    const enrichedPatents = await Promise.all(
      patents.map(patent => this.fetchPatentDetails(patent))
    );

    const validPatents = enrichedPatents.filter(p => p !== null);
    console.log(`Successfully enriched ${validPatents.length}/${patents.length} patents`);
    
    return validPatents;
  }

  /**
   * Fetch full patent details for a single patent
   * Uses fallback strategy: patent number → title search → original URL
   * @param {Object} patent - Basic patent object with patentNumber, title, url
   * @returns {Promise<Object|null>} - Enriched patent data or null
   */
  async fetchPatentDetails(patent) {
    // Strategy 1: Try fetching by patent number
    let html = await this.fetchByPatentNumber(patent.patentNumber);
    
    // Strategy 2: If failed and we have a title, try searching by title
    if (!html && patent.title) {
      console.log(`  → Fallback: Searching by title: "${patent.title.substring(0, 50)}..."`);
      html = await this.fetchByTitle(patent.title);
    }
    
    // Strategy 3: If we have the original URL, try that
    if (!html && patent.url) {
      console.log(`  → Fallback: Using original URL`);
      html = await this.fetchByUrl(patent.url);
    }
    
    // If all strategies failed, return original with empty fields
    if (!html) {
      console.error(`  ❌ All fetch strategies failed for ${patent.patentNumber}`);
      return {
        ...patent,
        claims: [],
        cpcCodes: [],
        ipcCodes: [],
        citations: { backward: [], forward: [] },
        fetchStatus: 'failed',
      };
    }
    
    // Successfully got HTML, extract data
    try {
      const enrichedData = {
        ...patent,
        claims: this.extractClaims(html),
        cpcCodes: this.extractCPCCodes(html),
        ipcCodes: this.extractIPCCodes(html),
        citations: this.extractCitations(html),
        abstract: this.extractAbstract(html) || patent.abstract,
        assignee: this.extractAssignee(html),
        inventors: this.extractInventors(html),
        filingDate: this.extractFilingDate(html),
        publicationDate: this.extractPublicationDate(html),
        fetchStatus: 'success',
      };
      
      return enrichedData;
    } catch (error) {
      console.error(`  ❌ Error extracting data:`, error.message);
      return {
        ...patent,
        claims: [],
        cpcCodes: [],
        ipcCodes: [],
        citations: { backward: [], forward: [] },
        fetchStatus: 'extraction_failed',
      };
    }
  }

  /**
   * Fetch patent HTML by patent number
   * @param {string} patentNumber - Patent number
   * @returns {Promise<string|null>} - HTML or null if failed
   */
  async fetchByPatentNumber(patentNumber) {
    try {
      const normalized = this.normalizePatentNumber(patentNumber);
      const url = `${this.baseUrl}/patent/${normalized}/en`;
      
      console.log(`Fetching details for ${normalized}...`);
      
      const response = await axios.get(url, {
        timeout: this.timeout,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        },
      });
      
      return response.data;
    } catch (error) {
      if (error.response?.status === 404) {
        console.warn(`  ⚠️  Patent ${patentNumber} not found (404)`);
      } else {
        console.error(`  ❌ Error fetching ${patentNumber}:`, error.message);
      }
      return null;
    }
  }

  /**
   * Search Google Patents by title and fetch first result
   * @param {string} title - Patent title
   * @returns {Promise<string|null>} - HTML or null if failed
   */
  async fetchByTitle(title) {
    try {
      // Google Patents search URL
      const searchQuery = encodeURIComponent(title);
      const searchUrl = `${this.baseUrl}/?q=${searchQuery}&oq=${searchQuery}`;
      
      const response = await axios.get(searchUrl, {
        timeout: this.timeout,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        },
      });
      
      const html = response.data;
      
      // Extract first result patent number from search results
      const patentMatch = html.match(/\/patent\/([A-Z]{2}\d{7,11}[A-Z]?\d?)/);
      if (patentMatch) {
        const foundNumber = patentMatch[1];
        console.log(`  ✅ Found via title search: ${foundNumber}`);
        
        // Fetch that patent's full page
        const patentUrl = `${this.baseUrl}/patent/${foundNumber}/en`;
        const patentResponse = await axios.get(patentUrl, {
          timeout: this.timeout,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
          },
        });
        
        return patentResponse.data;
      }
      
      return null;
    } catch (error) {
      console.error(`  ❌ Title search failed:`, error.message);
      return null;
    }
  }

  /**
   * Fetch patent HTML from original URL
   * @param {string} url - Original patent URL
   * @returns {Promise<string|null>} - HTML or null if failed
   */
  async fetchByUrl(url) {
    try {
      const response = await axios.get(url, {
        timeout: this.timeout,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        },
      });
      
      console.log(`  ✅ Fetched via original URL`);
      return response.data;
    } catch (error) {
      console.error(`  ❌ URL fetch failed:`, error.message);
      return null;
    }
  }

  /**
   * Extract claims from patent HTML
   * @param {string} html - Patent page HTML
   * @returns {Array<string>} - Array of claim strings
   */
  extractClaims(html) {
    const claims = [];
    
    // Pattern 1: Look for claims in div with itemprop="claims"
    const claimsMatch = html.match(/<div[^>]*itemprop="claims"[^>]*>([\s\S]*?)<\/div>/i);
    if (claimsMatch) {
      const claimsHtml = claimsMatch[1];
      
      // Extract individual claims (usually in <div class="claim-text">)
      const claimPattern = /<div[^>]*class="[^"]*claim-text[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;
      let match;
      
      while ((match = claimPattern.exec(claimsHtml)) !== null) {
        const claimText = this.cleanHtmlText(match[1]);
        if (claimText && claimText.length > 10) {
          claims.push(claimText);
        }
      }
    }

    // Fallback: Look for numbered claims pattern
    if (claims.length === 0) {
      const claimNumberPattern = /(?:^|\n)\s*(\d+)\.\s+([^\n]+(?:\n(?!\d+\.)[^\n]+)*)/gm;
      let match;
      
      while ((match = claimNumberPattern.exec(html)) !== null) {
        const claimText = this.cleanHtmlText(match[2]);
        if (claimText && claimText.length > 20) {
          claims.push(claimText);
        }
      }
    }

    console.log(`  Extracted ${claims.length} claims`);
    return claims.slice(0, 20); // Limit to first 20 claims
  }

  /**
   * Extract CPC classification codes
   * @param {string} html - Patent page HTML
   * @returns {Array<string>} - Array of CPC codes
   */
  extractCPCCodes(html) {
    const cpcCodes = new Set();
    
    // Pattern: CPC codes usually in format like "H04L29/06" or "G06F21/62"
    const cpcPattern = /([A-H]\d{2}[A-Z]\s*\d+\/\d+)/g;
    let match;
    
    while ((match = cpcPattern.exec(html)) !== null) {
      const code = match[1].replace(/\s+/g, '');
      cpcCodes.add(code);
    }

    // Also look for CPC in metadata sections
    const cpcSectionMatch = html.match(/<section[^>]*>\s*<h2[^>]*>(?:CPC|Classification)<\/h2>([\s\S]*?)<\/section>/i);
    if (cpcSectionMatch) {
      const cpcSection = cpcSectionMatch[1];
      const additionalCodes = cpcSection.match(/([A-H]\d{2}[A-Z]\d+\/\d+)/g);
      if (additionalCodes) {
        additionalCodes.forEach(code => cpcCodes.add(code.replace(/\s+/g, '')));
      }
    }

    const codes = Array.from(cpcCodes);
    console.log(`  Extracted ${codes.length} CPC codes: ${codes.slice(0, 5).join(', ')}`);
    return codes;
  }

  /**
   * Extract IPC classification codes
   * @param {string} html - Patent page HTML
   * @returns {Array<string>} - Array of IPC codes
   */
  extractIPCCodes(html) {
    const ipcCodes = new Set();
    
    // IPC codes have similar format to CPC
    const ipcPattern = /(?:IPC|International\s+Classification)[:\s]*([A-H]\d{2}[A-Z]\s*\d+\/\d+)/gi;
    let match;
    
    while ((match = ipcPattern.exec(html)) !== null) {
      const code = match[1].replace(/\s+/g, '');
      ipcCodes.add(code);
    }

    return Array.from(ipcCodes);
  }

  /**
   * Extract patent citations (backward and forward)
   * @param {string} html - Patent page HTML
   * @returns {Object} - {backward: [], forward: []}
   */
  extractCitations(html) {
    const backward = new Set();
    const forward = new Set();

    // Extract backward citations (cited by this patent)
    const citedPattern = /<a[^>]*href="\/patent\/(US\d+[A-Z]?\d?)[^"]*"[^>]*>/gi;
    let match;
    
    while ((match = citedPattern.exec(html)) !== null) {
      const patentNum = match[1];
      if (patentNum && patentNum !== 'US') {
        backward.add(patentNum);
      }
    }

    // Note: Forward citations require separate scraping or API access
    // For now, we'll leave forward citations empty

    console.log(`  Extracted ${backward.size} backward citations`);
    return {
      backward: Array.from(backward),
      forward: Array.from(forward),
    };
  }

  /**
   * Extract abstract text
   * @param {string} html - Patent page HTML
   * @returns {string|null} - Abstract text
   */
  extractAbstract(html) {
    // Look for abstract section
    const abstractMatch = html.match(/<section[^>]*itemprop="abstract"[^>]*>([\s\S]*?)<\/section>/i) ||
                         html.match(/<div[^>]*class="[^"]*abstract[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    
    if (abstractMatch) {
      return this.cleanHtmlText(abstractMatch[1]);
    }
    
    return null;
  }

  /**
   * Extract assignee (company/organization)
   * @param {string} html - Patent page HTML
   * @returns {string|null} - Assignee name
   */
  extractAssignee(html) {
    const assigneeMatch = html.match(/<dd[^>]*itemprop="assignee"[^>]*>([\s\S]*?)<\/dd>/i);
    if (assigneeMatch) {
      return this.cleanHtmlText(assigneeMatch[1]);
    }
    return null;
  }

  /**
   * Extract inventors
   * @param {string} html - Patent page HTML
   * @returns {Array<string>} - Array of inventor names
   */
  extractInventors(html) {
    const inventors = [];
    const inventorPattern = /<dd[^>]*itemprop="inventor"[^>]*>([\s\S]*?)<\/dd>/gi;
    let match;
    
    while ((match = inventorPattern.exec(html)) !== null) {
      const name = this.cleanHtmlText(match[1]);
      if (name) inventors.push(name);
    }
    
    return inventors;
  }

  /**
   * Extract filing date
   * @param {string} html - Patent page HTML
   * @returns {string|null} - Filing date
   */
  extractFilingDate(html) {
    const filingMatch = html.match(/(?:Filing|Application)\s+date[^<]*<time[^>]*>([^<]+)<\/time>/i);
    if (filingMatch) {
      return filingMatch[1].trim();
    }
    return null;
  }

  /**
   * Extract publication date
   * @param {string} html - Patent page HTML
   * @returns {string|null} - Publication date
   */
  extractPublicationDate(html) {
    const pubMatch = html.match(/Publication\s+date[^<]*<time[^>]*>([^<]+)<\/time>/i);
    if (pubMatch) {
      return pubMatch[1].trim();
    }
    return null;
  }

  /**
   * Clean HTML text by removing tags and decoding entities
   * @param {string} html - HTML string
   * @returns {string} - Clean text
   */
  cleanHtmlText(html) {
    return html
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Normalize patent number format
   * @param {string} patentNumber - Patent number in various formats
   * @returns {string} - Normalized format (e.g., US1234567A1)
   */
  normalizePatentNumber(patentNumber) {
    // Remove spaces and ensure proper format
    return patentNumber.replace(/\s+/g, '').toUpperCase();
  }

  /**
   * Validate if we can scrape Google Patents (rate limiting check)
   * @returns {boolean} - True if scraping is available
   */
  canScrape() {
    // In production, implement rate limiting logic here
    return true;
  }
}

export const googlePatentsService = new GooglePatentsService();
