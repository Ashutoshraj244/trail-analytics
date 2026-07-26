import { Insight } from '../models/Insight.model';
export const insightRepository = {
  async saveInsight(data) {
    const insight = new Insight(data);
    return insight.save();
  },
  async getLatestInsightForProject(projectId) {
    return Insight.findOne({
      projectId
    }).sort({
      createdAt: -1
    });
  },
  async getInsightsForProject(projectId) {
    return Insight.find({
      projectId
    }).sort({
      createdAt: -1
    });
  }
};