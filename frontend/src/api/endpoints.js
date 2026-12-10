import api from './client';

export const authApi = {
  register: async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    return data.data;
  },
  login: async (payload) => {
    const { data } = await api.post('/auth/login', payload);
    return data.data;
  },
  me: async () => {
    const { data } = await api.get('/auth/me');
    return data.data;
  },
  logout: async () => {
    const { data } = await api.post('/auth/logout');
    return data;
  },
};

export const clientsApi = {
  list: async (search = '') => {
    const { data } = await api.get('/clients', {
      params: search ? { search } : {},
    });
    return data.data.clients;
  },
  getById: async (id) => {
    const { data } = await api.get(`/clients/${id}`);
    return data.data;
  },
  create: async (payload) => {
    const { data } = await api.post('/clients', payload);
    return data.data.client;
  },
  update: async (id, payload) => {
    const { data } = await api.patch(`/clients/${id}`, payload);
    return data.data.client;
  },
  remove: async (id) => {
    const { data } = await api.delete(`/clients/${id}`);
    return data;
  },
};

export const casesApi = {
  list: async (params = {}) => {
    const { data } = await api.get('/cases', { params });
    return data.data.cases;
  },
  getById: async (id) => {
    const { data } = await api.get(`/cases/${id}`);
    return data.data;
  },
  create: async (payload) => {
    const { data } = await api.post('/cases', payload);
    return data.data.legalCase;
  },
  update: async (id, payload) => {
    const { data } = await api.patch(`/cases/${id}`, payload);
    return data.data.legalCase;
  },
  remove: async (id) => {
    const { data } = await api.delete(`/cases/${id}`);
    return data;
  },
};

export const documentsApi = {
  upload: async (file, caseId) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('caseId', caseId);
    const { data } = await api.post('/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.data.document;
  },
  list: async (caseId) => {
    const { data } = await api.get('/documents', {
      params: caseId ? { caseId } : {},
    });
    return data.data.documents;
  },
  getById: async (id) => {
    const { data } = await api.get(`/documents/${id}`);
    return data.data.document;
  },
  remove: async (id) => {
    const { data } = await api.delete(`/documents/${id}`);
    return data;
  },
};

export const aiApi = {
  chat: async (payload) => {
    const { data } = await api.post('/ai/chat', payload);
    return data.data;
  },
};

export const chatApi = {
  createSession: async (payload) => {
    const { data } = await api.post('/chat/sessions', payload);
    return data.data.session;
  },
  listSessions: async () => {
    const { data } = await api.get('/chat/sessions');
    return data.data.sessions;
  },
  getSessionMessages: async (sessionId) => {
    const { data } = await api.get(`/chat/sessions/${sessionId}/messages`);
    return data.data;
  },
  deleteSession: async (sessionId) => {
    const { data } = await api.delete(`/chat/sessions/${sessionId}`);
    return data;
  },
};

export const dashboardApi = {
  getStats: async () => {
    const { data } = await api.get('/dashboard/stats');
    return data.data;
  },
};
