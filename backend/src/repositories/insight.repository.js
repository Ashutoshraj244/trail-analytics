import { Insight } from '../models/Insight.model';
import { InsightRun } from '../models/InsightRun.model';

export const insightRepository = {
  async reserveRun(projectId, cooldownMs, now = new Date()) {
    try {
      await InsightRun.updateOne({
        projectId, nextRunAt: { $lte: now }
      }, {
        $set: { nextRunAt: new Date(now.getTime() + cooldownMs) }
      }, { upsert: true });
      return 0;
    } catch (error) {
      if (error.code !== 11000) throw error;
      const run = await InsightRun.findOne({ projectId }).select('nextRunAt').lean();
      return Math.max(1, Math.ceil(((run?.nextRunAt ?? now) - now) / 1000));
    }
  },
  async saveInsight(data) {
    return Insight.create(data);
  },
  async getInsightsForProject(projectId) {
    return Insight.find({ projectId }).sort({ createdAt: -1 }).lean();
  }
};
