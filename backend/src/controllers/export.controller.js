import { asyncHandler } from '../utils/asyncHandler';
import { exportService } from '../services/export.service';
import { ApiError } from '../utils/ApiError';
export const exportData = asyncHandler(async (req, res) => {
  const {
    projectId,
    type,
    format
  } = req.query;
  if (!['sessions', 'events'].includes(type)) throw new ApiError(400, 'type must be "sessions" or "events"');
  if (!['csv', 'json'].includes(format)) throw new ApiError(400, 'format must be "csv" or "json"');
  const result = type === 'sessions' ? await exportService.sessions(projectId, format) : await exportService.events(projectId, format);
  res.setHeader('Content-Type', result.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${type}.${format}"`);
  res.send(result.body);
});