import { createHash, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env';
import { projectIdSchema } from '../validators/common.validator';
import { ApiError } from '../utils/ApiError';

const demoProject = 'demo-project';
const tokenPattern = /^[A-Za-z0-9_-]{32,128}$/;
const digest = token => createHash('sha256').update(token).digest();

export function createDashboardAccess(projectTokens, demoToken = null) {
  if (!projectTokens || typeof projectTokens !== 'object' || Array.isArray(projectTokens)) {
    throw new Error('DASHBOARD_PROJECT_TOKENS must be a JSON object');
  }
  const entries = Object.entries(projectTokens);
  if (demoToken !== null) {
    if (Object.hasOwn(projectTokens, demoProject)) {
      throw new Error('Remove the private demo-project mapping before enabling public demo mode');
    }
    entries.push([demoProject, demoToken]);
  }
  const values = new Set();
  for (const [projectId, token] of entries) {
    if (!projectIdSchema.safeParse(projectId).success || typeof token !== 'string' ||
        !tokenPattern.test(token) || values.has(token)) {
      throw new Error('Configure one distinct base64url dashboard token per project (32–128 characters)');
    }
    values.add(token);
  }
  const projects = entries.map(([projectId, token]) => [projectId, digest(token)]);

  function authenticate(token) {
    if (typeof token !== 'string' || !tokenPattern.test(token)) return null;
    const presented = digest(token);
    let match = null;
    for (const [projectId, expected] of projects) {
      if (timingSafeEqual(presented, expected)) match = projectId;
    }
    return match;
  }

  function requireViewer(req, res, next) {
    res.set('Cache-Control', 'no-store');
    const bearer = /^Bearer ([A-Za-z0-9_-]+)$/i.exec(req.get('Authorization') ?? '');
    const projectId = authenticate(bearer?.[1]);
    if (!projectId) {
      res.set('WWW-Authenticate', 'Bearer');
      return next(new ApiError(401, 'Dashboard token required'));
    }
    for (const requested of [req.query.projectId, req.body?.projectId]) {
      if (typeof requested === 'string' && requested !== projectId) {
        return next(new ApiError(403, 'Dashboard token cannot access this project'));
      }
    }
    if (demoToken && projectId === demoProject && !['GET', 'HEAD'].includes(req.method)) {
      return next(new ApiError(403, 'Demo mode is read-only'));
    }
    req.dashboardProject = projectId;
    next();
  }

  return { authenticate, requireViewer, demoToken };
}

function configuredProjectTokens() {
  try {
    return JSON.parse(env.dashboardProjectTokens);
  } catch {
    throw new Error('DASHBOARD_PROJECT_TOKENS must be valid JSON');
  }
}

export const dashboardAccess = createDashboardAccess(configuredProjectTokens(), env.dashboardDemoToken);
