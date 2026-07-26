import { insightService } from '../services/insight.service';
export const insightController = {
  async analyze(req, res) {
    try {
      const {
        projectId
      } = req.body;
      if (!projectId) {
        return res.status(400).json({
          error: 'Missing projectId'
        });
      }
      const insight = await insightService.analyzeProject(projectId);
      res.json(insight);
    } catch (err) {
      if (err.message === 'COOLDOWN_ACTIVE') {
        return res.status(429).json({
          error: 'Please wait 5 minutes before running another analysis for this project.'
        });
      }
      console.error('Error analyzing project:', err);
      res.status(500).json({
        error: 'Internal server error during analysis'
      });
    }
  },
  async getInsights(req, res) {
    try {
      const {
        projectId
      } = req.params;
      if (!projectId) {
        return res.status(400).json({
          error: 'Missing projectId'
        });
      }
      const insights = await insightService.getInsights(projectId);
      res.json(insights);
    } catch (err) {
      console.error('Error fetching insights:', err);
      res.status(500).json({
        error: 'Internal server error'
      });
    }
  }
};