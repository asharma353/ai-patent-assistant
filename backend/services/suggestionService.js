import Anthropic from '@anthropic-ai/sdk';
import dotenv from 'dotenv';
import { cacheService } from './cacheService.js';

dotenv.config();

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

/**
 * SuggestionService - Generate AI-powered language alternatives to reduce overlap
 * Uses Claude API to create contextually appropriate patent language
 */
export class SuggestionService {
  /**
   * Create differentiation opportunities from similar patents even without direct overlap
   * Analyzes claims against prior art to proactively suggest more distinctive language
   * @param {Object} patentData - User's patent draft
   * @param {Array<Object>} similarPatents - Top similar patents from search
   * @returns {Promise<Array<Object>>} - Array of differentiation opportunity objects
   */
  async createDifferentiationOpportunities(patentData, similarPatents) {
    const { v4: uuidv4 } = await import('uuid');
    const opportunities = [];

    if (!patentData.claims || patentData.claims.length === 0) {
      return opportunities;
    }

    // Analyze each independent claim against top similar patents
    const independentClaims = patentData.claims.slice(0, 3); // Focus on first 3 claims

    for (let i = 0; i < independentClaims.length && i < 3; i++) {
      const claim = independentClaims[i];
      
      // Use the most similar patent for comparison
      const priorArt = similarPatents[0];
      
      opportunities.push({
        id: uuidv4(),
        draftSection: 'claims',
        draftText: claim,
        draftPosition: { start: 0, end: claim.length },
        priorArtText: priorArt.abstract || priorArt.title,
        priorArtSource: {
          patentNumber: priorArt.patentNumber,
          title: priorArt.title,
          url: priorArt.url,
          sourceType: 'abstract',
        },
        overlapLength: 0,
        overlapScore: 0, // No direct overlap, but potential for improvement
        severity: 'low',
        status: 'pending',
        context: claim,
        type: 'differentiation', // Special type for preventive improvements
        opportunityType: 'preventive-differentiation',
      });
    }

    return opportunities;
  }

  /**
   * Generate alternative language suggestions for an overlap
   * @param {Object} overlap - Overlap object from overlapAnalysisService
   * @param {Object} patentData - Full patent draft data
   * @param {number} numSuggestions - Number of suggestions to generate (default: 3)
   * @returns {Promise<Array<Object>>} - Array of suggestion objects
   */
  async generateSuggestions(overlap, patentData, numSuggestions = 3, bypassCache = false) {
    try {
      console.log(`Generating ${numSuggestions} suggestions for overlap in ${overlap.draftSection}...`);

      // Generate cache key based on overlap content and context
      const cacheKey = cacheService.generateCacheKey(
        'claude:suggestions',
        overlap.draftText,
        overlap.priorArtText,
        overlap.draftSection,
        numSuggestions
      );

      // Use cache wrapper
      const suggestions = await cacheService.wrap(
        cacheKey,
        async () => {
          // Cache miss - generate suggestions
          const prompt = this.buildSuggestionPrompt(overlap, patentData, numSuggestions);

          const response = await anthropic.messages.create({
            model: 'claude-sonnet-4-5-20250929',
            max_tokens: 4096,
            temperature: 0.7, // Some creativity for alternatives
            messages: [
              {
                role: 'user',
                content: prompt,
              },
            ],
          });

          const assistantMessage = response.content[0].text;
          
          // Parse the structured response
          return this.parseSuggestionResponse(assistantMessage, overlap);
        },
        cacheService.TTL.SUGGESTIONS,
        bypassCache
      );

      console.log(`Generated ${suggestions.length} suggestions successfully`);
      
      return suggestions;
    } catch (error) {
      console.error('Suggestion generation error:', error);
      throw new Error('Failed to generate language suggestions');
    }
  }

  /**
   * Build the prompt for Claude to generate suggestions
   * @param {Object} overlap - Overlap object
   * @param {Object} patentData - Full patent draft data
   * @param {number} numSuggestions - Number of suggestions
   * @returns {string} - Formatted prompt
   */
  buildSuggestionPrompt(overlap, patentData, numSuggestions) {
    const sectionContext = this.getSectionContext(overlap.draftSection, patentData);
    const isPreventiveDifferentiation = overlap.overlapScore === 0 || overlap.type === 'differentiation';

    if (isPreventiveDifferentiation) {
      return `You are a patent attorney expert helping to proactively strengthen patent language to maximize distinctiveness from prior art.

**CRITICAL**: Even though there is NO DIRECT OVERLAP detected, you MUST analyze the claim against the prior art and provide ${numSuggestions} substantive improvements that make the claim materially more distinct and defensible.

**TASK**: Generate ${numSuggestions} enhanced versions of the claim that will:
1. Add specific technical details that distinguish from the prior art
2. Emphasize unique features, methods, or configurations not present in prior art
3. Use more precise technical terminology that differentiates your invention
4. Strengthen claim scope while maintaining distinctiveness
5. Remain compliant with USPTO patent formatting requirements
6. Preserve the core invention while adding defensive language

**YOUR CLAIM**:
"${overlap.draftText}"

**SIMILAR PRIOR ART FOR COMPARISON**:
Patent: ${overlap.priorArtSource.patentNumber}
Title: ${overlap.priorArtSource.title}
Text: "${overlap.priorArtText}"

**GOAL**: Construct language that is materially different from the prior art by adding specific technical elements, novel features, or unique combinations that clearly distinguish your invention.

**GUIDELINES**:
- Identify gaps or differences between your claim and the prior art
- Add specific technical details that don't appear in the prior art
- Use alternative terminology that conveys the same invention differently
- Emphasize novel aspects (methods, configurations, combinations)
- Make the claim more defensive against prior art challenges
- Each suggestion should feel distinctly different from the prior art language
- Focus on what makes YOUR invention unique

**OUTPUT FORMAT**:
For each suggestion, provide in this EXACT format:

SUGGESTION 1:
PRIOR_ART_REFERENCE: [Quote the specific line or phrase from the prior art that this change addresses]
REVISED_TEXT: [your enhanced claim with added distinctive features]
REASONING: [explain what technical elements you added to differentiate from the referenced prior art line]
TECHNICAL_ACCURACY: [score 0-100]
OVERLAP_REDUCTION: [estimated % of increased distinctiveness]

SUGGESTION 2:
PRIOR_ART_REFERENCE: [Quote the specific line or phrase from the prior art]
REVISED_TEXT: [your enhanced claim]
REASONING: [brief explanation of how this differs from the referenced prior art]
TECHNICAL_ACCURACY: [score 0-100]
OVERLAP_REDUCTION: [estimated % of increased distinctiveness]

[Continue for all ${numSuggestions} suggestions]

**IMPORTANT**: Always include PRIOR_ART_REFERENCE to show which specific part of the prior art motivated each suggestion.

Generate your ${numSuggestions} enhanced claim versions now:`;
    }

    return `You are a patent attorney expert helping to revise patent language to reduce overlap with prior art while maintaining technical accuracy and patent claim validity.

**CRITICAL**: You MUST provide ${numSuggestions} substantive alternative phrasings. These overlaps have been flagged as significant (≥5% similarity) and require meaningful improvements. Do not suggest minor word changes - provide genuine alternatives that substantially differentiate from the prior art.

**TASK**: Generate ${numSuggestions} alternative phrasings for the overlapping text below that will:
1. Significantly reduce similarity to the prior art (aim for 50%+ reduction)
2. Maintain the same technical meaning and invention scope
3. Use different vocabulary, terminology, and sentence structure
4. Remain compliant with USPTO patent formatting requirements
5. Preserve the legal strength of the claim/description
6. Emphasize unique aspects of the invention that distinguish it from prior art

**SECTION**: ${this.getSectionDisplayName(overlap.draftSection)}

**OVERLAPPING TEXT FROM YOUR DRAFT**:
"${overlap.draftText}"

**PRIOR ART TEXT THAT OVERLAPS**:
"${overlap.priorArtText}"

**PRIOR ART SOURCE**:
Patent: ${overlap.priorArtSource.patentNumber}
Title: ${overlap.priorArtSource.title}

**SURROUNDING CONTEXT IN YOUR DRAFT**:
${overlap.context}

**FULL SECTION CONTENT** (for reference):
${sectionContext}

**GUIDELINES**:
- Use synonyms and alternative technical terminology
- Completely rephrase sentence structure and organization
- Emphasize unique aspects and novel features of the invention
- Add specific technical details that distinguish from prior art
- Maintain precise technical meaning and scope
- Keep patent claim format if this is a claim (single sentence if from claims section)
- Ensure each revision is SUBSTANTIVE, not just minor word changes
- Each suggestion should feel distinctly different from the prior art
- For lower overlap scores (5-30%), still provide meaningful alternatives that strengthen differentiation

**OUTPUT FORMAT**:
For each suggestion, provide in this EXACT format:

SUGGESTION 1:
PRIOR_ART_REFERENCE: [Quote the exact overlapping phrase or line from the prior art that this revision addresses]
REVISED_TEXT: [your alternative phrasing here]
REASONING: [brief explanation of how this reduces overlap from the referenced prior art while maintaining meaning]
TECHNICAL_ACCURACY: [score 0-100]
OVERLAP_REDUCTION: [estimated % reduction in overlap]

SUGGESTION 2:
PRIOR_ART_REFERENCE: [Quote the exact overlapping phrase from the prior art]
REVISED_TEXT: [your alternative phrasing here]
REASONING: [brief explanation referencing the prior art quote]
TECHNICAL_ACCURACY: [score 0-100]
OVERLAP_REDUCTION: [estimated % reduction in overlap]

[Continue for all ${numSuggestions} suggestions]

**IMPORTANT**: Always include PRIOR_ART_REFERENCE to highlight exactly which phrase from the prior art overlaps with your text.

Generate your ${numSuggestions} suggestions now:`;
  }

  /**
   * Get full section context for the overlap
   * @param {string} sectionKey - Section identifier
   * @param {Object} patentData - Full patent data
   * @returns {string} - Section content
   */
  getSectionContext(sectionKey, patentData) {
    switch (sectionKey) {
      case 'claims':
        if (patentData.claims && patentData.claims.length > 0) {
          return patentData.claims.map((claim, idx) => `Claim ${idx + 1}: ${claim}`).join('\n\n');
        }
        return '';
      case 'abstract':
        return patentData.abstract || '';
      case 'summary':
        return patentData.summary || '';
      case 'detailedDescription':
        return patentData.detailedDescription || '';
      case 'background':
        return patentData.background || '';
      case 'fieldOfInvention':
        return patentData.fieldOfInvention || '';
      default:
        return '';
    }
  }

  /**
   * Get display name for section
   * @param {string} sectionKey - Section identifier
   * @returns {string} - Display name
   */
  getSectionDisplayName(sectionKey) {
    const displayNames = {
      claims: 'Claims',
      abstract: 'Abstract',
      summary: 'Summary of the Invention',
      detailedDescription: 'Detailed Description',
      background: 'Background',
      fieldOfInvention: 'Field of Invention',
    };
    return displayNames[sectionKey] || sectionKey;
  }

  /**
   * Parse Claude's response into structured suggestions
   * @param {string} response - Claude's response text
   * @param {Object} overlap - Original overlap object
   * @returns {Array<Object>} - Array of suggestion objects
   */
  parseSuggestionResponse(response, overlap) {
    const suggestions = [];
    
    // Split by SUGGESTION markers
    const suggestionBlocks = response.split(/SUGGESTION \d+:/i).slice(1);

    suggestionBlocks.forEach((block, index) => {
      try {
        // Extract fields using regex
        const priorArtRefMatch = block.match(/PRIOR_ART_REFERENCE:\s*(.+?)(?=\nREVISED_TEXT:|$)/is);
        const revisedTextMatch = block.match(/REVISED_TEXT:\s*(.+?)(?=\nREASONING:|$)/is);
        const reasoningMatch = block.match(/REASONING:\s*(.+?)(?=\nTECHNICAL_ACCURACY:|$)/is);
        const technicalAccuracyMatch = block.match(/TECHNICAL_ACCURACY:\s*(\d+)/i);
        const overlapReductionMatch = block.match(/OVERLAP_REDUCTION:\s*(\d+)/i);

        if (revisedTextMatch) {
          const suggestion = {
            id: index + 1,
            overlapId: overlap.id,
            priorArtReference: priorArtRefMatch ? priorArtRefMatch[1].trim() : overlap.priorArtText,
            revisedText: revisedTextMatch[1].trim(),
            reasoning: reasoningMatch ? reasoningMatch[1].trim() : 'Alternative phrasing provided',
            technicalAccuracy: technicalAccuracyMatch ? parseInt(technicalAccuracyMatch[1]) : 85,
            overlapReduction: overlapReductionMatch ? parseInt(overlapReductionMatch[1]) : 50,
            originalText: overlap.draftText,
            section: overlap.draftSection,
            position: overlap.draftPosition,
          };

          suggestions.push(suggestion);
        }
      } catch (error) {
        console.error('Error parsing suggestion block:', error);
      }
    });

    // Fallback: if parsing failed, try to extract any coherent text
    if (suggestions.length === 0) {
      console.warn('Failed to parse structured response, attempting fallback extraction');
      const lines = response.split('\n').filter(line => line.trim().length > 20);
      
      if (lines.length > 0) {
        suggestions.push({
          id: 1,
          overlapId: overlap.id,
          priorArtReference: overlap.priorArtText,
          revisedText: lines[0].replace(/^(REVISED_TEXT:|SUGGESTION \d+:)/i, '').trim(),
          reasoning: 'Alternative phrasing to reduce overlap with prior art',
          technicalAccuracy: 80,
          overlapReduction: 50,
          originalText: overlap.draftText,
          section: overlap.draftSection,
          position: overlap.draftPosition,
        });
      }
    }

    return suggestions;
  }

  /**
   * Generate suggestions for multiple overlaps in batch
   * @param {Array<Object>} overlaps - Array of overlap objects
   * @param {Object} patentData - Full patent draft data
   * @param {number} maxConcurrent - Max concurrent API calls (default: 3)
   * @returns {Promise<Object>} - Map of overlapId to suggestions array
   */
  async generateBatchSuggestions(overlaps, patentData, maxConcurrent = 3) {
    console.log(`Generating suggestions for ${overlaps.length} overlaps in batches...`);
    
    const results = new Map();
    const batches = [];

    // Create batches
    for (let i = 0; i < overlaps.length; i += maxConcurrent) {
      batches.push(overlaps.slice(i, i + maxConcurrent));
    }

    // Process batches sequentially
    for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
      const batch = batches[batchIndex];
      console.log(`Processing batch ${batchIndex + 1}/${batches.length} (${batch.length} overlaps)...`);

      const batchPromises = batch.map(overlap =>
        this.generateSuggestions(overlap, patentData, 3)
          .then(suggestions => ({ overlapId: overlap.id, suggestions }))
          .catch(error => {
            console.error(`Error generating suggestions for overlap ${overlap.id}:`, error);
            return { overlapId: overlap.id, suggestions: [], error: error.message };
          })
      );

      const batchResults = await Promise.all(batchPromises);
      
      batchResults.forEach(result => {
        results.set(result.overlapId, result.suggestions);
      });

      // Small delay between batches to avoid rate limiting
      if (batchIndex < batches.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    console.log(`Batch suggestion generation complete. Generated for ${results.size} overlaps.`);
    
    return Object.fromEntries(results);
  }

  /**
   * Apply a suggestion to the patent draft
   * @param {Object} suggestion - Suggestion object
   * @param {Object} patentData - Current patent draft
   * @returns {Object} - Updated patent data
   */
  applySuggestionToDraft(suggestion, patentData) {
    const updatedData = { ...patentData };
    const section = suggestion.section;
    const position = suggestion.position;

    switch (section) {
      case 'claims': {
        if (updatedData.claims && updatedData.claims.length > 0) {
          // Find which claim contains this text
          const claimIndex = updatedData.claims.findIndex(claim =>
            claim.toLowerCase().includes(suggestion.originalText.toLowerCase())
          );

          if (claimIndex !== -1) {
            // Replace the overlapping text in that claim
            updatedData.claims[claimIndex] = updatedData.claims[claimIndex].replace(
              new RegExp(this.escapeRegex(suggestion.originalText), 'i'),
              suggestion.revisedText
            );
          }
        }
        break;
      }

      case 'abstract': {
        if (updatedData.abstract) {
          updatedData.abstract = updatedData.abstract.replace(
            new RegExp(this.escapeRegex(suggestion.originalText), 'i'),
            suggestion.revisedText
          );
        }
        break;
      }

      case 'summary': {
        if (updatedData.summary) {
          updatedData.summary = updatedData.summary.replace(
            new RegExp(this.escapeRegex(suggestion.originalText), 'i'),
            suggestion.revisedText
          );
        }
        break;
      }

      case 'detailedDescription': {
        if (updatedData.detailedDescription) {
          updatedData.detailedDescription = updatedData.detailedDescription.replace(
            new RegExp(this.escapeRegex(suggestion.originalText), 'i'),
            suggestion.revisedText
          );
        }
        break;
      }

      case 'background': {
        if (updatedData.background) {
          updatedData.background = updatedData.background.replace(
            new RegExp(this.escapeRegex(suggestion.originalText), 'i'),
            suggestion.revisedText
          );
        }
        break;
      }

      case 'fieldOfInvention': {
        if (updatedData.fieldOfInvention) {
          updatedData.fieldOfInvention = updatedData.fieldOfInvention.replace(
            new RegExp(this.escapeRegex(suggestion.originalText), 'i'),
            suggestion.revisedText
          );
        }
        break;
      }
    }

    return updatedData;
  }

  /**
   * Escape special regex characters
   * @param {string} text - Text to escape
   * @returns {string} - Escaped text
   */
  escapeRegex(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * Validate that a suggestion maintains technical accuracy
   * @param {string} originalText - Original text
   * @param {string} revisedText - Revised text
   * @returns {Promise<Object>} - Validation result
   */
  async validateSuggestion(originalText, revisedText) {
    try {
      const prompt = `You are a patent attorney expert. Compare these two texts and determine if they convey the same technical meaning and maintain patent claim validity.

ORIGINAL TEXT:
"${originalText}"

REVISED TEXT:
"${revisedText}"

Analyze:
1. Do they describe the same technical concept?
2. Is the scope of the invention preserved?
3. Are there any significant technical differences?
4. Would this revision weaken the patent claim?

Respond with:
VALID: [YES/NO]
TECHNICAL_ACCURACY: [0-100 score]
CONCERNS: [any concerns, or "none"]
EXPLANATION: [brief explanation]`;

      const response = await anthropic.messages.create({
        model: 'claude-sonnet-4-5-20250929',
        max_tokens: 1024,
        messages: [{ role: 'user', content: prompt }],
      });

      const text = response.content[0].text;
      
      const validMatch = text.match(/VALID:\s*(YES|NO)/i);
      const scoreMatch = text.match(/TECHNICAL_ACCURACY:\s*(\d+)/i);
      const concernsMatch = text.match(/CONCERNS:\s*(.+?)(?=\nEXPLANATION:|$)/is);
      const explanationMatch = text.match(/EXPLANATION:\s*(.+?)$/is);

      return {
        isValid: validMatch ? validMatch[1].toUpperCase() === 'YES' : false,
        technicalAccuracy: scoreMatch ? parseInt(scoreMatch[1]) : 0,
        concerns: concernsMatch ? concernsMatch[1].trim() : 'Unknown',
        explanation: explanationMatch ? explanationMatch[1].trim() : '',
      };
    } catch (error) {
      console.error('Validation error:', error);
      return {
        isValid: false,
        technicalAccuracy: 0,
        concerns: 'Validation failed',
        explanation: error.message,
      };
    }
  }
}

export const suggestionService = new SuggestionService();
