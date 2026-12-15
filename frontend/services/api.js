import axios from 'axios';
import { getDashboardToken } from './dashboardAccess';

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api',
  timeout: 15_000
});

function authorization(projectId, token = getDashboardToken(projectId)) {
  return token ? { Authorization: 'Bearer ' + token } : {};
}

async function get(path, projectId, params) {
  const { data } = await api.get(path, { headers: authorization(projectId), params });
  return data;
}

export const endpoints = {
  async demoToken() {
    const { data } = await api.get('/dashboard/demo');
    return data.token;
  },
  verifyAccess(projectId, token) {
    return api.get('/dashboard/access', {
      params: { projectId }, headers: authorization(projectId, token)
    });
  },
  overview: (projectId, days) => get('/analytics/overview', projectId, { projectId, days }),
  pages: async (projectId, days) => (await get('/analytics/pages', projectId, { projectId, days })).pages,
  funnel: async (projectId, steps, days) =>
    (await get('/analytics/funnel', projectId, { projectId, steps: steps.join(','), days })).funnel,
  retention: async projectId => (await get('/analytics/retention', projectId, { projectId })).retention,
  sessions: (projectId, page, limit, sort, search, device, browser) =>
    get('/sessions', projectId, { projectId, page, limit, sort, search, device, browser }),
  sessionDetail: (projectId, sessionId) =>
    get('/sessions/' + encodeURIComponent(sessionId), projectId),
  heatmap: (projectId, page) => get('/heatmap', projectId, { projectId, page }),
  users: (projectId, page, limit, search) => get('/users', projectId, { projectId, page, limit, search }),
  async export(projectId, type, format) {
    return api.get('/export', {
      headers: authorization(projectId),
      params: { projectId, type, format },
      responseType: 'blob'
    });
  },
  insights: projectId => get('/insights/' + encodeURIComponent(projectId), projectId),
  async analyze(projectId) {
    const { data } = await api.post('/insights/analyze', { projectId }, {
      headers: authorization(projectId),
      timeout: 120_000
    });
    return data;
  }
};
