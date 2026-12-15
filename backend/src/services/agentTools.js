import { z } from 'zod';
import { analyticsService } from './analytics.service';
import { heatmapService } from './heatmap.service';
import { projectIdSchema } from '../validators/common.validator';

const days = z.number().int().min(1).max(90);
const page = z.string().min(1).max(2048);
const dayParameter = { type: 'INTEGER', description: 'Past days, between 1 and 90' };

const tools = {
  getFunnel: {
    description: 'Get ordered conversion counts for a sequence of pages',
    properties: {
      steps: { type: 'ARRAY', items: { type: 'STRING' } },
      days: dayParameter
    },
    schema: z.object({ steps: z.array(page).min(1).max(20), days }),
    run: (projectId, args, options) => analyticsService.funnel(projectId, args.steps, args.days, options)
  },
  getRetention: {
    description: 'Get day 1, 7 and 30 retention for the current project',
    properties: {},
    schema: z.object({}),
    run: (projectId, _args, options) => analyticsService.retention(projectId, options)
  },
  getPageStats: {
    description: 'Get visits, clicks and time on the most viewed pages',
    properties: { days: dayParameter },
    schema: z.object({ days }),
    run: (projectId, args, options) => analyticsService.pages(projectId, args.days, options, 50)
  },
  getHeatmapSummary: {
    description: 'Get the busiest normalized viewport points for one page',
    properties: { pageUrl: { type: 'STRING' } },
    schema: z.object({ pageUrl: page }),
    run: async (projectId, args, options) => {
      const heatmap = await heatmapService.clicksForPage(projectId, args.pageUrl, options);
      return { ...heatmap, points: heatmap.points.slice(0, 25) };
    }
  }
};

export const geminiTools = [{ functionDeclarations: Object.entries(tools).map(([name, tool]) => {
  const required = Object.keys(tool.properties);
  return {
    name,
    description: tool.description,
    ...(required.length ? { parameters: { type: 'OBJECT', properties: tool.properties, required } } : {})
  };
}) }];

export async function executeTool(name, args, projectId, options) {
  if (!Object.hasOwn(tools, name)) throw new Error('Unsupported tool');
  const tool = tools[name];
  return tool.run(projectIdSchema.parse(projectId), tool.schema.parse(args ?? {}), options);
}
