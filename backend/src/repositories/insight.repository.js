import { Insight } from '../models/Insight.model';

export const insightRepository = {
  getInsightsForProject(projectId) {
    return Insight.find({ projectId }).sort({ createdAt: -1 }).lean();
  }
};
