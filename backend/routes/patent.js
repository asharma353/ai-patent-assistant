import express from 'express';
import { sessionManager } from '../services/sessionManager.js';
import { pdfGenerator } from '../services/pdfGenerator.js';
import { storageService } from '../services/storageService.js';

export const patentRouter = express.Router();

// Get current patent draft
patentRouter.get('/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const session = await sessionManager.getSession(sessionId);

    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    res.json({
      patentData: session.patentData,
      completedSections: session.completedSections,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update patent section
patentRouter.post('/:sessionId/section', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { sectionName, content } = req.body;

    if (!sectionName || !content) {
      return res.status(400).json({ error: 'sectionName and content are required' });
    }

    const session = await sessionManager.getSession(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // Update patent data
    const updatedSession = await sessionManager.updatePatentData(sessionId, {
      [sectionName]: content,
    });

    // Mark section as complete
    await sessionManager.markSectionComplete(sessionId, sectionName);

    res.json({
      message: 'Section updated successfully',
      patentData: updatedSession.patentData,
      completedSections: updatedSession.completedSections,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Export patent as formatted text
patentRouter.get('/:sessionId/export', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const session = await sessionManager.getSession(sessionId);

    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const { patentData } = session;

    // Format patent document
    let patentDocument = '';

    if (patentData.title) {
      patentDocument += `TITLE\n\n${patentData.title}\n\n`;
      patentDocument += '=' .repeat(80) + '\n\n';
    }

    if (patentData.abstract) {
      patentDocument += `ABSTRACT\n\n${patentData.abstract}\n\n`;
      patentDocument += '=' .repeat(80) + '\n\n';
    }

    if (patentData.fieldOfInvention) {
      patentDocument += `FIELD OF INVENTION\n\n${patentData.fieldOfInvention}\n\n`;
      patentDocument += '=' .repeat(80) + '\n\n';
    }

    if (patentData.background) {
      patentDocument += `BACKGROUND OF THE INVENTION\n\n${patentData.background}\n\n`;
      patentDocument += '=' .repeat(80) + '\n\n';
    }

    if (patentData.summary) {
      patentDocument += `SUMMARY OF THE INVENTION\n\n${patentData.summary}\n\n`;
      patentDocument += '=' .repeat(80) + '\n\n';
    }

    if (patentData.detailedDescription) {
      patentDocument += `DETAILED DESCRIPTION\n\n${patentData.detailedDescription}\n\n`;
      patentDocument += '=' .repeat(80) + '\n\n';
    }

    if (patentData.claims && patentData.claims.length > 0) {
      patentDocument += `CLAIMS\n\n`;
      patentData.claims.forEach((claim, index) => {
        patentDocument += `${index + 1}. ${claim}\n\n`;
      });
      patentDocument += '=' .repeat(80) + '\n\n';
    }

    res.json({
      document: patentDocument,
      patentData: patentData,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Export patent as PDF
patentRouter.get('/:sessionId/export-pdf', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const session = await sessionManager.getSession(sessionId);

    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const { patentData } = session;

    // Generate PDF
    const pdfDoc = pdfGenerator.generatePDF(patentData);

    // Set response headers
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=patent-application.pdf');

    // Pipe the PDF to the response
    pdfDoc.pipe(res);
  } catch (error) {
    console.error('PDF generation error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Save session
patentRouter.post('/:sessionId/save', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { name } = req.body;
    
    const session = await sessionManager.getSession(sessionId);

    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const savedSession = await storageService.saveSession(sessionId, session, name);

    res.json({
      message: 'Session saved successfully',
      savedName: savedSession.savedName,
      savedAt: savedSession.savedAt,
    });
  } catch (error) {
    console.error('Save session error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Load session
patentRouter.get('/saved/:sessionId/load', async (req, res) => {
  try {
    const { sessionId } = req.params;
    
    const savedSession = await storageService.loadSession(sessionId);

    if (!savedSession) {
      return res.status(404).json({ error: 'Saved session not found' });
    }

    // Restore session in memory
    sessionManager.sessions.set(sessionId, savedSession);

    res.json({
      message: 'Session loaded successfully',
      session: {
        sessionId: savedSession.id,
        conversationHistory: savedSession.conversationHistory,
        patentData: savedSession.patentData,
        completedSections: savedSession.completedSections,
      },
    });
  } catch (error) {
    console.error('Load session error:', error);
    res.status(500).json({ error: error.message });
  }
});

// List all saved sessions
patentRouter.get('/saved/list/all', async (req, res) => {
  try {
    const sessions = await storageService.listSavedSessions();
    res.json({ sessions });
  } catch (error) {
    console.error('List sessions error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Delete saved session
patentRouter.delete('/saved/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;
    
    const deleted = await storageService.deleteSession(sessionId);

    if (!deleted) {
      return res.status(404).json({ error: 'Saved session not found' });
    }

    res.json({ message: 'Session deleted successfully' });
  } catch (error) {
    console.error('Delete session error:', error);
    res.status(500).json({ error: error.message });
  }
});
