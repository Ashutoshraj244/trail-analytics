import { asyncHandler } from '../utils/asyncHandler';
import { userService } from '../services/user.service';
export const listUsers = asyncHandler(async (req, res) => {
  const {
    projectId,
    page,
    limit,
    search
  } = req.query;
  const result = await userService.list(projectId, Number(page) || 1, Number(limit) || 20, search);
  res.json({
    success: true,
    ...result
  });
});
export const getUser = asyncHandler(async (req, res) => {
  const {
    projectId
  } = req.query;
  const result = await userService.getDetail(req.params.id, projectId);
  res.json({
    success: true,
    ...result
  });
});