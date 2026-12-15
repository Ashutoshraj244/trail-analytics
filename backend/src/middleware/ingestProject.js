import { Project } from '../models/Project.model';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

export const requireIngestProject = asyncHandler(async (req, _res, next) => {
  const events = Array.isArray(req.body) ? req.body : [req.body];
  const projectId = events[0].projectId;
  if (events.some(event => event.projectId !== projectId)) throw new ApiError(400, 'Use one project per event batch');
  const project = await Project.findOne({ _id: projectId, archivedAt: null }).select('allowedOrigins').lean();
  if (!project) throw new ApiError(404, 'Project not found');
  if (project.allowedOrigins.length && !project.allowedOrigins.includes(req.get('Origin'))) {
    throw new ApiError(403, 'Tracking origin is not allowed');
  }
  req.ingestProject = projectId;
  next();
});
