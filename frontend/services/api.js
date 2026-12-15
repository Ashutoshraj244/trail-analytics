import axios from 'axios';

export const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
const api = axios.create({ baseURL: apiUrl, timeout: 15_000, withCredentials: true });

api.interceptors.response.use(undefined, error => {
  if (error.response?.status === 401 && !error.config?.url?.startsWith('/auth/') && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('trail:session-expired'));
  }
  return Promise.reject(error);
});

async function get(path, params) {
  return (await api.get(path, { params })).data;
}

export const endpoints = {
  account: async () => {
    try { return (await get('/auth/me')).account; } catch (error) {
      if (error.response?.status === 401) return null;
      throw error;
    }
  },
  authOptions: () => get('/auth/options'),
  login: async input => (await api.post('/auth/login', input)).data.account,
  register: input => api.post('/auth/register', input),
  logout: () => api.post('/auth/logout'),
  google: async () => (await api.post('/auth/google')).data.url,
  projects: async () => (await get('/projects')).projects,
  createProject: async input => (await api.post('/projects', input)).data.project,
  updateProject: async (id, input) => (await api.patch('/projects/' + encodeURIComponent(id), input)).data.project,
  archiveProject: id => api.delete('/projects/' + encodeURIComponent(id)),
  overview: (projectId, days) => get('/analytics/overview', { projectId, days }),
  pages: async (projectId, days) => (await get('/analytics/pages', { projectId, days })).pages,
  funnel: async (projectId, steps, days) =>
    (await get('/analytics/funnel', { projectId, steps: steps.join(','), days })).funnel,
  retention: async projectId => (await get('/analytics/retention', { projectId })).retention,
  sessions: (projectId, page, limit, sort, search, device, browser) =>
    get('/sessions', { projectId, page, limit, sort, search, device, browser }),
  sessionDetail: (projectId, sessionId) => get('/sessions/' + encodeURIComponent(sessionId), { projectId }),
  heatmap: (projectId, page) => get('/heatmap', { projectId, page }),
  users: (projectId, page, limit, search) => get('/users', { projectId, page, limit, search }),
  export: (projectId, type, format) => api.get('/export', { params: { projectId, type, format }, responseType: 'blob' }),
  insights: projectId => get('/insights/' + encodeURIComponent(projectId), { projectId }),
  insightJob: async projectId => (await get('/insights/jobs', { projectId })).job,
  analyze: async projectId => (await api.post('/insights/analyze', { projectId })).data.job
};
