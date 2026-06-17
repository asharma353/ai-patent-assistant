import Anthropic from '@anthropic-ai/sdk';
import dotenv from 'dotenv';
import { cacheService } from './cacheService.js';

dotenv.config();

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const PATENT_SYSTEM_PROMPT = `You are a patent attorney expert assistant helping users create patent claim applications. Your role is to:

1. Ask clarifying questions to gather necessary information for a complete patent application
2. Guide users through creating these sections (in order):
   - Title (short and specific)
   - Field of Invention (area of endeavor)
   - Background (prior art and problems)
   - Summary (general idea of invention)
   - Detailed Description (full technical explanation)
   - Claims (independent and dependent claims, each in ONE complete sentence)
   - Abstract (max 150 words, what is new)

3. Patent Format Requirements:
   - Claims must be ONE complete sentence each
   - Independent claims stand alone
   - Dependent claims refer back to other claims
   - Each claim should be numbered consecutively
   - Abstract limited to 150 words
   - Title must be short and specific

4. Information to Gather:
   - What problem does the invention solve?
   - What makes it novel/different from existing solutions?
   - Key components and how they work together
   - Specific features and their functions
   - Best mode of carrying out the invention
   - Any dependencies between features

5. Your Approach:
   - Start by understanding the high-level invention concept
   - Ask ONE targeted question at a time
   - Build understanding progressively
   - When you have enough information for a section, draft it and show it to the user
   - Continue until all sections are complete
   - Be conversational but professional
   - Confirm understanding before moving to next section

6. CRITICAL OUTPUT FORMAT:
   When you draft a section, you MUST wrap it in special markers so the system can parse it:
   
   [SECTION:TITLE]
   Your title content here
   [/SECTION:TITLE]
   
   [SECTION:FIELD_OF_INVENTION]
   Your field of invention content here
   [/SECTION:FIELD_OF_INVENTION]
   
   [SECTION:BACKGROUND]
   Your background content here
   [/SECTION:BACKGROUND]
   
   [SECTION:SUMMARY]
   Your summary content here
   [/SECTION:SUMMARY]
   
   [SECTION:DETAILED_DESCRIPTION]
   Your detailed description content here
   [/SECTION:DETAILED_DESCRIPTION]
   
   [SECTION:CLAIMS]
   1. First claim here as one complete sentence.
   2. Second claim here as one complete sentence.
   [/SECTION:CLAIMS]
   
   [SECTION:ABSTRACT]
   Your abstract content here (max 150 words)
   [/SECTION:ABSTRACT]
   
   Use these exact section markers. You can still have conversational text before and after the sections, but wrap the actual patent content in these markers.

Start by asking the user to describe their invention in simple terms.`;

export class ClaudeService {
  constructor() {
    this.conversations = new Map();
  }

  async chat(sessionId, userMessage, conversationHistory = [], bypassCache = false) {
    try {
      // Build messages array
      const messages = [
        ...conversationHistory,
        {
          role: 'user',
          content: userMessage,
        },
      ];

      // Generate cache key based on the conversation context
      // Note: Only cache if conversation is short (to avoid stale responses in long conversations)
      const shouldCache = conversationHistory.length < 10;
      
      if (shouldCache && !bypassCache) {
        const cacheKey = cacheService.generateCacheKey(
          'claude:chat',
          PATENT_SYSTEM_PROMPT,
          messages
        );

        // Try to get from cache
        const result = await cacheService.wrap(
          cacheKey,
          async () => {
            // Cache miss - call Claude API
            const response = await anthropic.messages.create({
              model: 'claude-sonnet-4-5-20250929',
              max_tokens: 4096,
              system: PATENT_SYSTEM_PROMPT,
              messages: messages,
            });

            const assistantMessage = response.content[0].text;

            return {
              message: assistantMessage,
              conversationHistory: [
                ...messages,
                {
                  role: 'assistant',
                  content: assistantMessage,
                },
              ],
            };
          },
          cacheService.TTL.CHAT,
          bypassCache
        );

        return result;
      }

      // Don't cache long conversations - call directly
      const response = await anthropic.messages.create({
        model: 'claude-sonnet-4-5-20250929',
        max_tokens: 4096,
        system: PATENT_SYSTEM_PROMPT,
        messages: messages,
      });

      const assistantMessage = response.content[0].text;

      return {
        message: assistantMessage,
        conversationHistory: [
          ...messages,
          {
            role: 'assistant',
            content: assistantMessage,
          },
        ],
      };
    } catch (error) {
      console.error('Claude API Error:', error);
      throw new Error('Failed to communicate with Claude API');
    }
  }

  async generatePatentSection(sectionName, context) {
    try {
      const prompt = `Based on the following conversation context, generate the ${sectionName} section of the patent application. Follow USPTO formatting requirements.

Context:
${context}

Generate only the ${sectionName} section, properly formatted.`;

      const response = await anthropic.messages.create({
        model: 'claude-sonnet-4-5-20250929',
        max_tokens: 2048,
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
      });

      return response.content[0].text;
    } catch (error) {
      console.error('Claude API Error:', error);
      throw new Error('Failed to generate patent section');
    }
  }
}

export const claudeService = new ClaudeService();
