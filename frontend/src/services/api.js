import axios from 'axios';

const API_BASE_URL = 'http://localhost:3001/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const chatAPI = {
  createSession: async () => {
    const response = await api.post('/chat/session');
    return response.data;
  },

  sendMessage: async (sessionId, message) => {
    const response = await api.post('/chat/message', {
      sessionId,
      message,
    });
    return response.data;
  },

  getSession: async (sessionId) => {
    const response = await api.get(`/chat/session/${sessionId}`);
    return response.data;
  },
};

export const patentAPI = {
  getPatentDraft: async (sessionId) => {
    const response = await api.get(`/patent/${sessionId}`);
    return response.data;
  },

  updateSection: async (sessionId, sectionName, content) => {
    const response = await api.post(`/patent/${sessionId}/section`, {
      sectionName,
      content,
    });
    return response.data;
  },

  exportPatent: async (sessionId) => {
    const response = await api.get(`/patent/${sessionId}/export`);
    return response.data;
  },

  exportPatentPDF: async (sessionId) => {
    const response = await api.get(`/patent/${sessionId}/export-pdf`, {
      responseType: 'blob',
    });
    return response.data;
  },

  saveSession: async (sessionId, name) => {
    const response = await api.post(`/patent/${sessionId}/save`, { name });
    return response.data;
  },

  loadSession: async (sessionId) => {
    const response = await api.get(`/patent/saved/${sessionId}/load`);
    return response.data;
  },

  listSavedSessions: async () => {
    const response = await api.get('/patent/saved/list/all');
    return response.data;
  },

  deleteSavedSession: async (sessionId) => {
    const response = await api.delete(`/patent/saved/${sessionId}`);
    return response.data;
  },
};

export default api;
