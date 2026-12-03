import { ApiError } from '../utils/ApiError';
import { sessionRepository } from '../repositories/session.repository';
import { eventRepository } from '../repositories/event.repository';
export const sessionService = {
  async list(projectId, page, limit, sort, filters) {
    const {
      items,
      total
    } = await sessionRepository.list(projectId, page, limit, sort, filters);
    return {
      items,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    };
  },
  async getDetail(projectId, sessionId) {
    const session = await sessionRepository.findById(projectId, sessionId);
    if (!session) throw new ApiError(404, `No session found with id ${sessionId}`);
    const timeline = await eventRepository.timelineForSession(projectId, sessionId);
    return {
      session,
      timeline
    };
  }
};