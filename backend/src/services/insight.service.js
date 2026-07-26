import { insightRepository } from '../repositories/insight.repository';
import { runAgentLoop } from './llmClient';
const COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes

export const insightService = {
  async analyzeProject(projectId) {
    // 1. Cooldown Check
    const latestInsight = await insightRepository.getLatestInsightForProject(projectId);
    if (latestInsight) {
      const timeSinceLastRun = Date.now() - latestInsight.createdAt.getTime();
      if (timeSinceLastRun < COOLDOWN_MS) {
        throw new Error('COOLDOWN_ACTIVE');
      }
    }

    // 2. Run the Agentic Loop
    const result = await runAgentLoop(projectId);

    // 3. Persist the result (unless it's a rate limit fallback)
    if (result.isFallback) {
      return {
        projectId,
        finding: result.finding,
        evidence: result.evidence,
        suggestedAction: result.suggestedAction,
        toolsUsed: result.toolsUsed || [],
        createdAt: new Date()
      };
    }
    const savedInsight = await insightRepository.saveInsight({
      projectId,
      finding: result.finding,
      evidence: result.evidence,
      suggestedAction: result.suggestedAction,
      toolsUsed: result.toolsUsed || []
    });
    return savedInsight;
  },
  async getInsights(projectId) {
    return insightRepository.getInsightsForProject(projectId);
  }
};