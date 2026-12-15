import { env } from '../config/env';
import { Project } from '../models/Project.model';
import { authenticateSession } from '../services/auth.service';
import { asyncHandler } from '../utils/asyncHandler';
import { ApiError } from '../utils/ApiError';
import { projectIdSchema } from '../validators/common.validator';

export function requireDashboardOrigin(req, _res, next) {
  if (!env.clientOrigins.includes(req.get('Origin'))) return next(new ApiError(403, 'Untrusted dashboard origin'));
  next();
}

export const requireAccount = asyncHandler(async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const auth = await authenticateSession(req.headers.cookie);
  if (!auth) throw new ApiError(401, 'Sign in to continue');
  req.account = auth.account;
  next();
});

export async function ownedProject(accountId, projectId) {
  if (!projectIdSchema.safeParse(projectId).success) return null;
  return Project.findOne({ _id: projectId, ownerId: accountId, archivedAt: null }).lean();
}

export const requireProject = asyncHandler(async (req, _res, next) => {
  const parsed = projectIdSchema.safeParse(req.query.projectId ?? req.body?.projectId);
  if (!parsed.success) throw new ApiError(400, 'Valid projectId required');
  if (req.query.projectId !== undefined && req.body?.projectId !== undefined &&
      req.query.projectId !== req.body.projectId) throw new ApiError(400, 'Conflicting project IDs');
  const project = await ownedProject(req.account.id, parsed.data);
  if (!project) throw new ApiError(404, 'Project not found');
  req.dashboardProject = project._id;
  req.analyticsVersion = project.analyticsVersion ?? 1;
  next();
});
