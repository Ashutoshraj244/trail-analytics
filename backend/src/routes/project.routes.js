import { Router } from 'express';
import { z } from 'zod';
import { Project } from '../models/Project.model';
import { requireDashboardOrigin } from '../middleware/accountAccess';
import { randomToken } from '../services/auth.service';
import { asyncHandler } from '../utils/asyncHandler';
import { ApiError } from '../utils/ApiError';

const normalizedUrl = z.string().max(2048).refine(value => {
  if (!/^https?:\/\//i.test(value) || !URL.canParse(value)) return false;
  const url = new URL(value);
  return !url.username && !url.password;
});
const settings = z.object({
  name: z.string().trim().min(1).max(100),
  websiteUrl: normalizedUrl.or(z.literal('')).optional(),
  allowedOrigins: z.array(normalizedUrl.transform(url => new URL(url).origin)).max(20).optional()
});

function serialize(project) {
  return { id: project._id, name: project.name, websiteUrl: project.websiteUrl, allowedOrigins: project.allowedOrigins };
}

export const projectRoutes = Router();
projectRoutes.get('/', asyncHandler(async (req, res) => {
  const projects = await Project.find({ ownerId: req.account.id, archivedAt: null }).sort({ createdAt: 1 }).lean();
  res.json({ projects: projects.map(serialize) });
}));
projectRoutes.post('/', requireDashboardOrigin, asyncHandler(async (req, res) => {
  const parsed = settings.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, 'Enter valid project settings');
  const project = await Project.create({ ...parsed.data, _id: randomToken(), ownerId: req.account.id });
  res.status(201).json({ project: serialize(project) });
}));
projectRoutes.get('/:projectId', asyncHandler(async (req, res) => {
  const project = await Project.findOne({ _id: req.params.projectId, ownerId: req.account.id, archivedAt: null }).lean();
  if (!project) throw new ApiError(404, 'Project not found');
  res.json({ project: serialize(project) });
}));
projectRoutes.patch('/:projectId', requireDashboardOrigin, asyncHandler(async (req, res) => {
  const parsed = settings.partial().safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, 'Enter valid project settings');
  const project = await Project.findOneAndUpdate(
    { _id: req.params.projectId, ownerId: req.account.id, archivedAt: null }, { $set: parsed.data, $inc: { analyticsVersion: 1 } }, { new: true }
  ).lean();
  if (!project) throw new ApiError(404, 'Project not found');
  res.json({ project: serialize(project) });
}));
projectRoutes.delete('/:projectId', requireDashboardOrigin, asyncHandler(async (req, res) => {
  const result = await Project.updateOne(
    { _id: req.params.projectId, ownerId: req.account.id, archivedAt: null }, { $set: { archivedAt: new Date() }, $inc: { analyticsVersion: 1 } }
  );
  if (!result.matchedCount) throw new ApiError(404, 'Project not found');
  res.sendStatus(204);
}));
