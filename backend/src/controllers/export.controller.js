import { asyncHandler } from '../utils/asyncHandler';
import { exportService } from '../services/export.service';
export const exportData = asyncHandler(async (req, res) => {
  const {
    projectId,
    type,
    format
  } = req.query;
  const result = type === 'sessions' ? await exportService.sessions(projectId, format) : await exportService.events(projectId, format);
  res.setHeader('Content-Type', result.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${type}.${format}"`);
  res.setHeader("X-Export-Truncated", String(result.truncated));
  res.setHeader("X-Export-Row-Limit", String(result.rowLimit));
  res.send(result.body);
});
