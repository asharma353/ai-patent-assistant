/**
 * Patent Section Parser
 * Extracts structured patent sections from Claude responses
 */

const SECTION_MAPPING = {
  TITLE: 'title',
  FIELD_OF_INVENTION: 'fieldOfInvention',
  BACKGROUND: 'background',
  SUMMARY: 'summary',
  DETAILED_DESCRIPTION: 'detailedDescription',
  CLAIMS: 'claims',
  ABSTRACT: 'abstract',
};

export class PatentParser {
  /**
   * Parse a Claude response and extract patent sections
   * @param {string} response - The Claude response text
   * @returns {Object} - { sections: {}, completedSections: [] }
   */
  parse(response) {
    const sections = {};
    const completedSections = [];

    // Regex pattern to match section markers
    const sectionPattern = /\[SECTION:(\w+)\]\s*([\s\S]*?)\s*\[\/SECTION:\1\]/gi;
    
    console.log('Parsing response for patent sections...');
    
    let match;
    while ((match = sectionPattern.exec(response)) !== null) {
      const sectionType = match[1]; // e.g., "TITLE", "CLAIMS"
      const content = match[2].trim();
      
      console.log(`Found section: ${sectionType}`);
      
      // Map section type to patentData field name
      const fieldName = SECTION_MAPPING[sectionType];
      
      if (fieldName) {
        if (fieldName === 'claims') {
          // Parse claims into array
          sections[fieldName] = this.parseClaims(content);
        } else {
          sections[fieldName] = content;
        }
        
        completedSections.push(fieldName);
        console.log(`Mapped to field: ${fieldName}`);
      } else {
        console.log(`Warning: Unknown section type: ${sectionType}`);
      }
    }

    console.log(`Total sections found: ${Object.keys(sections).length}`);

    return {
      sections,
      completedSections,
    };
  }

  /**
   * Parse claims text into an array of individual claims
   * @param {string} claimsText - The claims section content
   * @returns {Array} - Array of claim strings
   */
  parseClaims(claimsText) {
    const claims = [];
    
    // Split by numbered claims (e.g., "1.", "2.", etc.)
    const claimPattern = /^\s*\d+\.\s*(.+?)(?=^\s*\d+\.|$)/gms;
    
    let match;
    while ((match = claimPattern.exec(claimsText)) !== null) {
      const claim = match[1].trim();
      if (claim) {
        claims.push(claim);
      }
    }

    // If no numbered claims found, try alternative format
    if (claims.length === 0) {
      // Try splitting by newlines and filtering out empty lines
      const lines = claimsText.split('\n')
        .map(line => line.trim())
        .filter(line => line.length > 0 && /^\d+\./.test(line));
      
      lines.forEach(line => {
        const claim = line.replace(/^\d+\.\s*/, '').trim();
        if (claim) {
          claims.push(claim);
        }
      });
    }

    return claims;
  }

  /**
   * Check if a response contains any patent sections
   * @param {string} response - The Claude response text
   * @returns {boolean}
   */
  hasSections(response) {
    return /\[SECTION:\w+\]/.test(response);
  }
}

export const patentParser = new PatentParser();
