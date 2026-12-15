import { insightRepository } from '../repositories/insight.repository';
import { assertInsightConfigured, runAgentLoop } from './llmClient';
import { ApiError } from '../utils/ApiError';

const COOLDOWN_MS = 5 * 60_000;

export const insightService = {
  async analyzeProject(projectId) {
    assertInsightConfigured();
    const retryAfter = await insightRepository.reserveRun(projectId, COOLDOWN_MS);
    if (retryAfter) {
      const error = new ApiError(429, 'Analysis cooldown is active');
      error.retryAfter = retryAfter;
      throw error;
    }
    const result = await runAgentLoop(projectId);
    return insightRepository.saveInsight({ ...result, projectId });
  },
  async getInsights(projectId) {
    return insightRepository.getInsightsForProject(projectId);
  }
};
