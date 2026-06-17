import express from 'express';
import { claudeService } from '../services/claudeService.js';
import { sessionManager } from '../services/sessionManager.js';
import { patentParser } from '../services/patentParser.js';

export const chatRouter = express.Router();

// Create new chat session
chatRouter.post('/session', async (req, res) => {
  try {
    const session = await sessionManager.createSession();
    res.json({
      sessionId: session.id,
      message: 'Session created successfully',
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Send message and get response
chatRouter.post('/message', async (req, res) => {
  try {
    const { sessionId, message } = req.body;

    if (!sessionId || !message) {
      return res.status(400).json({ error: 'sessionId and message are required' });
    }

    const session = await sessionManager.getSession(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // Get response from Claude
    const { message: assistantMessage, conversationHistory } = await claudeService.chat(
      sessionId,
      message,
      session.conversationHistory
    );

    // Update session with new conversation history
    await sessionManager.updateConversationHistory(sessionId, conversationHistory);

    // Parse the response for patent sections
    const { sections, completedSections } = patentParser.parse(assistantMessage);

    // Update patent data if sections were found
    if (Object.keys(sections).length > 0) {
      console.log(`Updating session with ${Object.keys(sections).length} sections:`, Object.keys(sections));
      await sessionManager.updatePatentData(sessionId, sections);
      
      // Mark sections as complete
      for (const sectionName of completedSections) {
        await sessionManager.markSectionComplete(sessionId, sectionName);
      }
    } else {
      console.log('No sections found in Claude response');
    }

    // Get updated session data to return
    const updatedSession = await sessionManager.getSession(sessionId);

    res.json({
      message: assistantMessage,
      sessionId: sessionId,
      patentData: updatedSession.patentData,
      completedSections: updatedSession.completedSections,
    });
  } catch (error) {
    console.error('Chat error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get session data
chatRouter.get('/session/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const session = await sessionManager.getSession(sessionId);

    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    res.json({
      sessionId: session.id,
      conversationHistory: session.conversationHistory,
      completedSections: session.completedSections,
      patentData: session.patentData,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
