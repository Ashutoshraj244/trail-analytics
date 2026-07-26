"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
// Mock the entire GoogleGenAI module
jest.mock('@google/genai', () => {
  return {
    GoogleGenAI: jest.fn().mockImplementation(() => {
      return {
        models: {
          generateContent: jest.fn().mockImplementation(() => {
            const error = new Error('Please retry in 0.0s');
            error.status = 429;
            throw error;
          })
        }
      };
    })
  };
});
describe('LLM Client Rate Limit Logic', () => {
  let generateContentMock;
  beforeEach(() => {
    jest.clearAllMocks();
    jest.resetModules();
  });
  it('should gracefully return a fallback if 429 rate limit is exhausted', async () => {
    process.env.GEMINI_API_KEY = 'test_key';
    const {
      runAgentLoop
    } = require('../src/services/llmClient');

    // We mock executeTool just in case, though it shouldn't be reached
    jest.mock('../src/services/agentTools', () => ({
      tools: [],
      executeTool: jest.fn()
    }));
    const result = await runAgentLoop('test-project');

    // Should return the fallback JSON
    expect(result.finding).toContain('Free Tier');
    expect(result.isFallback).toBe(true);
  });
});