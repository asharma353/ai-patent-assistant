import { useState, useEffect } from 'react';
import { X, Save, FolderOpen, Trash2, Clock } from 'lucide-react';
import { patentAPI } from '../services/api';

function SaveLoadModal({ isOpen, onClose, sessionId, onLoadSession }) {
  const [activeTab, setActiveTab] = useState('save');
  const [saveName, setSaveName] = useState('');
  const [savedSessions, setSavedSessions] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  useEffect(() => {
    if (isOpen && activeTab === 'load') {
      loadSavedSessions();
    }
  }, [isOpen, activeTab]);

  const loadSavedSessions = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const { sessions } = await patentAPI.listSavedSessions();
      setSavedSessions(sessions);
    } catch (err) {
      setError('Failed to load saved sessions');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    if (!sessionId) return;

    setIsLoading(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const { savedName } = await patentAPI.saveSession(sessionId, saveName);
      setSuccessMessage(`Saved as "${savedName}"`);
      setSaveName('');
      setTimeout(() => {
        setSuccessMessage(null);
      }, 3000);
    } catch (err) {
      setError('Failed to save session');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoad = async (savedSessionId) => {
    setIsLoading(true);
    setError(null);

    try {
      const { session } = await patentAPI.loadSession(savedSessionId);
      onLoadSession(session);
      onClose();
    } catch (err) {
      setError('Failed to load session');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async (savedSessionId) => {
    if (!confirm('Are you sure you want to delete this saved patent?')) {
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      await patentAPI.deleteSavedSession(savedSessionId);
      await loadSavedSessions();
    } catch (err) {
      setError('Failed to delete session');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[80vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h2 className="text-xl font-bold text-gray-900">Save / Load Patent</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-200">
          <button
            onClick={() => setActiveTab('save')}
            className={`flex-1 px-6 py-3 font-medium transition-colors ${
              activeTab === 'save'
                ? 'text-primary-600 border-b-2 border-primary-600'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Save className="w-4 h-4 inline mr-2" />
            Save Current
          </button>
          <button
            onClick={() => setActiveTab('load')}
            className={`flex-1 px-6 py-3 font-medium transition-colors ${
              activeTab === 'load'
                ? 'text-primary-600 border-b-2 border-primary-600'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <FolderOpen className="w-4 h-4 inline mr-2" />
            Load Saved
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[calc(80vh-180px)]">
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg text-green-700 text-sm">
              {successMessage}
            </div>
          )}

          {activeTab === 'save' ? (
            <div>
              <p className="text-sm text-gray-600 mb-4">
                Save your current patent draft to continue working on it later.
              </p>
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Name (optional)
                </label>
                <input
                  type="text"
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  placeholder="e.g., Temporal Displacement Device"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>
              <button
                onClick={handleSave}
                disabled={isLoading}
                className="w-full bg-primary-600 hover:bg-primary-700 text-white px-6 py-3 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? 'Saving...' : 'Save Patent Draft'}
              </button>
            </div>
          ) : (
            <div>
              {isLoading ? (
                <div className="text-center py-8 text-gray-500">
                  Loading saved patents...
                </div>
              ) : savedSessions.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <FolderOpen className="w-12 h-12 mx-auto mb-3 text-gray-400" />
                  <p>No saved patents found</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {savedSessions.map((session) => (
                    <div
                      key={session.id}
                      className="border border-gray-200 rounded-lg p-4 hover:border-primary-400 transition-colors"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <h3 className="font-medium text-gray-900 mb-1">
                            {session.savedName}
                          </h3>
                          <p className="text-sm text-gray-600 mb-2">
                            {session.title || 'Untitled'}
                          </p>
                          <div className="flex items-center text-xs text-gray-500">
                            <Clock className="w-3 h-3 mr-1" />
                            {formatDate(session.savedAt)}
                            <span className="mx-2">•</span>
                            {session.completedSections.length} sections completed
                          </div>
                        </div>
                        <div className="flex space-x-2 ml-4">
                          <button
                            onClick={() => handleLoad(session.id)}
                            disabled={isLoading}
                            className="px-3 py-1 bg-primary-600 hover:bg-primary-700 text-white text-sm rounded transition-colors disabled:opacity-50"
                          >
                            Load
                          </button>
                          <button
                            onClick={() => handleDelete(session.id)}
                            disabled={isLoading}
                            className="px-3 py-1 bg-red-50 hover:bg-red-100 text-red-600 text-sm rounded transition-colors disabled:opacity-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default SaveLoadModal;
