import { useState, useEffect } from 'react';
import { chatAPI, patentAPI } from './services/api';
import Header from './components/Header';
import ChatInterface from './components/ChatInterface';
import PatentPreview from './components/PatentPreview';
import ProgressTracker from './components/ProgressTracker';
import SaveLoadModal from './components/SaveLoadModal';
import SimilarPatentsPanel from './components/SimilarPatentsPanel';
import OverlapAnalysisPanel from './components/OverlapAnalysisPanel';
import { FileText } from 'lucide-react';

function App() {
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [patentData, setPatentData] = useState(null);
  const [completedSections, setCompletedSections] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showSaveLoadModal, setShowSaveLoadModal] = useState(false);
  const [similarityComplete, setSimilarityComplete] = useState(false);

  // Initialize session on mount
  useEffect(() => {
    initializeSession();
  }, []);

  const initializeSession = async () => {
    try {
      const { sessionId: newSessionId } = await chatAPI.createSession();
      setSessionId(newSessionId);
      
      // Add welcome message
      setMessages([
        {
          role: 'assistant',
          content: "Welcome to Patent Assist! I'll help you create a patent claim application. Let's start by understanding your invention. Please describe your invention in simple terms - what it is and what problem it solves.",
        },
      ]);
    } catch (err) {
      setError('Failed to initialize session. Please refresh the page.');
      console.error('Session initialization error:', err);
    }
  };

  const sendMessage = async (userMessage) => {
    if (!sessionId || !userMessage.trim()) return;

    setIsLoading(true);
    setError(null);

    // Add user message to chat
    const newMessages = [...messages, { role: 'user', content: userMessage }];
    setMessages(newMessages);

    try {
      // Send message to backend
      const { 
        message: assistantMessage, 
        patentData: updatedPatentData, 
        completedSections: updatedSections 
      } = await chatAPI.sendMessage(sessionId, userMessage);

      // Add assistant response
      setMessages([...newMessages, { role: 'assistant', content: assistantMessage }]);

      // Update patent data and completed sections if returned
      if (updatedPatentData) {
        setPatentData(updatedPatentData);
      }
      if (updatedSections) {
        setCompletedSections(updatedSections);
      }
    } catch (err) {
      setError('Failed to send message. Please try again.');
      console.error('Send message error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const exportPatent = async () => {
    if (!sessionId) return;

    try {
      const { document } = await patentAPI.exportPatent(sessionId);
      
      // Create downloadable file
      const blob = new Blob([document], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'patent-application.txt';
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError('Failed to export patent. Please try again.');
      console.error('Export error:', err);
    }
  };

  const handlePatentUpdate = (updatedPatentData) => {
    // Update patent data when suggestions are applied
    setPatentData(updatedPatentData);
  };

  const handleLoadSession = (loadedSession) => {
    // Update all state with loaded session data
    setSessionId(loadedSession.sessionId);
    setMessages(loadedSession.conversationHistory);
    setPatentData(loadedSession.patentData);
    setCompletedSections(loadedSession.completedSections);
    setShowSaveLoadModal(false);
  };

  if (!sessionId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
        <div className="text-center">
          <FileText className="w-16 h-16 text-primary-600 mx-auto mb-4 animate-pulse" />
          <p className="text-lg text-gray-600">Initializing Patent Assist...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <Header 
        onExport={exportPatent} 
        onSaveLoad={() => setShowSaveLoadModal(true)}
        hasPatentData={completedSections.length > 0} 
      />
      
      <SaveLoadModal
        isOpen={showSaveLoadModal}
        onClose={() => setShowSaveLoadModal(false)}
        sessionId={sessionId}
        onLoadSession={handleLoadSession}
      />
      
      <main className="container mx-auto px-4 py-6 max-w-7xl">
        {error && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
            {error}
          </div>
        )}

        {/* Top Row: Chat Interface (left) and Progress Tracker (right) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          <div className="lg:col-span-2">
            <ChatInterface
              messages={messages}
              onSendMessage={sendMessage}
              isLoading={isLoading}
            />
          </div>
          <div>
            <ProgressTracker completedSections={completedSections} />
          </div>
        </div>

        {/* Middle Row: Patent Preview - Full Width */}
        <div className="mb-6">
          <PatentPreview patentData={patentData} sessionId={sessionId} />
        </div>

        {/* Bottom Row: Analysis Panels Side by Side */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Similar Patents Panel */}
          <SimilarPatentsPanel 
            sessionId={sessionId}
            patentData={patentData}
            onAnalyze={(results) => {
              // Mark similarity as complete when results are received
              if (results && results.success) {
                setSimilarityComplete(true);
              }
            }}
          />
          
          {/* Overlap Analysis Panel */}
          <OverlapAnalysisPanel
            sessionId={sessionId}
            patentData={patentData}
            onUpdate={handlePatentUpdate}
            similarityComplete={similarityComplete}
          />
        </div>
      </main>
    </div>
  );
}

export default App;
