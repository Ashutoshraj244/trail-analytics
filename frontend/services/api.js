import axios from 'axios';
export const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api'
});
export const endpoints = {
  overview: async (projectId, days) => {
    const {
      data
    } = await api.get('/analytics/overview', {
      params: {
        projectId,
        days
      }
    });
    return data;
  },
  pages: async (projectId, days) => {
    const {
      data
    } = await api.get('/analytics/pages', {
      params: {
        projectId,
        days
      }
    });
    return data.pages;
  },
  funnel: async (projectId, steps, days) => {
    const {
      data
    } = await api.get('/analytics/funnel', {
      params: {
        projectId,
        steps: steps.join(','),
        days
      }
    });
    return data.funnel;
  },
  retention: async projectId => {
    const {
      data
    } = await api.get('/analytics/retention', {
      params: {
        projectId
      }
    });
    return data.retention;
  },
  sessions: async (projectId, page, limit, sort, search, device, browser) => {
    const {
      data
    } = await api.get('/sessions', {
      params: {
        projectId,
        page,
        limit,
        sort,
        search: search || undefined,
        device: device || undefined,
        browser: browser || undefined
      }
    });
    return data;
  },
  sessionDetail: async sessionId => {
    const {
      data
    } = await api.get(`/sessions/${sessionId}`);
    return data;
  },
  heatmap: async (projectId, page) => {
    const {
      data
    } = await api.get('/heatmap', {
      params: {
        projectId,
        page
      }
    });
    return data;
  },
  users: async (projectId, page, limit, search) => {
    const {
      data
    } = await api.get('/users', {
      params: {
        projectId,
        page,
        limit,
        search: search || undefined
      }
    });
    return data;
  },
  exportUrl: (projectId, type, format) => {
    const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
    return `${base}/export?projectId=${encodeURIComponent(projectId)}&type=${type}&format=${format}`;
  },
  insights: async projectId => {
    const {
      data
    } = await api.get(`/insights/${projectId}`);
    return data;
  },
  analyze: async projectId => {
    const {
      data
    } = await api.post('/insights/analyze', {
      projectId
    });
    return data;
  }
};