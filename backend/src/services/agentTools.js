import { analyticsService } from './analytics.service';
import { heatmapService } from './heatmap.service';

/**
 * Defines a tool that the LLM can call.
 * The schema matches what most LLM APIs (like Gemini and OpenAI) expect
 * for function calling declarations.
 */

export const tools = [{
  name: 'getFunnel',
  description: 'Calculates the conversion funnel across a sequence of pages for a given project over a time range. Use this to find out where users are dropping off in a multi-step flow.',
  parameters: {
    type: 'OBJECT',
    properties: {
      projectId: {
        type: 'STRING',
        description: 'The project ID to analyze'
      },
      steps: {
        type: 'ARRAY',
        items: {
          type: 'STRING'
        },
        description: 'Array of URL paths representing the funnel steps (e.g., ["/", "/pricing", "/checkout"])'
      },
      days: {
        type: 'INTEGER',
        description: 'Number of past days to analyze (e.g., 7 or 30)'
      }
    },
    required: ['projectId', 'steps', 'days']
  },
  execute: async args => {
    // Wrapper around the existing analytics service
    return analyticsService.funnel(args.projectId, args.steps, args.days);
  }
}, {
  name: 'getRetention',
  description: 'Gets the day-1, day-7, and day-30 user retention metrics for a project. Use this to see if users are returning to the site after their first visit.',
  parameters: {
    type: 'OBJECT',
    properties: {
      projectId: {
        type: 'STRING',
        description: 'The project ID to analyze'
      }
    },
    required: ['projectId']
  },
  execute: async args => {
    return analyticsService.retention(args.projectId);
  }
}, {
  name: 'getPageStats',
  description: 'Gets statistics (views, clicks, unique visitors, average time on page) for all pages in a project over a time range. Use this to find the most popular or engaging pages.',
  parameters: {
    type: 'OBJECT',
    properties: {
      projectId: {
        type: 'STRING',
        description: 'The project ID to analyze'
      },
      days: {
        type: 'INTEGER',
        description: 'Number of past days to analyze (e.g., 7 or 30)'
      }
    },
    required: ['projectId', 'days']
  },
  execute: async args => {
    return analyticsService.pages(args.projectId, args.days);
  }
}, {
  name: 'getHeatmapSummary',
  description: 'Gets aggregated click coordinate data for a specific page. Use this to determine if users are interacting with a page, or to find out exactly where they are clicking.',
  parameters: {
    type: 'OBJECT',
    properties: {
      projectId: {
        type: 'STRING',
        description: 'The project ID to analyze'
      },
      pageUrl: {
        type: 'STRING',
        description: 'The URL path of the page (e.g., "/pricing")'
      }
    },
    required: ['projectId', 'pageUrl']
  },
  execute: async args => {
    return heatmapService.clicksForPage(args.projectId, args.pageUrl);
  }
}];

/**
 * Helper dispatcher function to execute a tool by name
 */
export async function executeTool(name, args) {
  const tool = tools.find(t => t.name === name);
  if (!tool) {
    throw new Error(`Tool ${name} not found`);
  }
  return tool.execute(args);
}