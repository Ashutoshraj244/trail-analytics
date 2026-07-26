import { ApiError } from '../utils/ApiError';
import { userRepository } from '../repositories/user.repository';
import { sessionRepository } from '../repositories/session.repository';
export const userService = {
  async list(projectId, page, limit, search) {
    const {
      items,
      total
    } = await userRepository.list(projectId, page, limit, search);
    return {
      items,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    };
  },
  async getDetail(userId, projectId) {
    const user = await userRepository.findOne(userId, projectId);
    if (!user) throw new ApiError(404, `No user found with id ${userId}`);
    const {
      items: sessions
    } = await sessionRepository.list(projectId, 1, 50, '-startTime', {});
    const userSessions = sessions.filter(s => s.userId === userId);
    return {
      user,
      sessions: userSessions
    };
  }
};