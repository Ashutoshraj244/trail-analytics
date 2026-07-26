import { GoogleGenAI } from '@google/genai';
import { tools, executeTool } from './agentTools';

// The Google GenAI client needs to be initialized.
// We'll throw an error if the key is missing to fail fast.
const apiKey = process.env.GEMINI_API_KEY;
const ai = apiKey ? new GoogleGenAI({
  apiKey
}) : null;

// Convert our standard tools into the exact format Gemini expects
const geminiTools = [{
  functionDeclarations: tools.map(t => ({
    name: t.name,
    description: t.description,
    parameters: t.parameters
  }))
}];
export async function runAgentLoop(projectId) {
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured');
  }
  const MAX_ITERATIONS = 10;
  let iteration = 0;
  const history = [];
  const toolsUsed = [];
  const systemInstruction = `
    You are an autonomous Agentic Insights analyzer for the Trail analytics platform.
    Your job is to analyze the data for a given project using the provided tools.
    
    You MUST explore the data using tool calls. Check funnel conversion, retention rates, 
    and general page statistics to find an interesting pattern.
    
    If you find no data or very sparse data, state that clearly as your finding rather than hallucinating.
    
    You MUST return your final answer as a raw JSON object matching this schema exactly (no markdown formatting, no \`\`\`json blocks):
    {
      "finding": "string, the single most significant pattern found",
      "evidence": "string, the specific metric(s) that support it",
      "suggestedAction": "string, what the user should investigate/try next"
    }
  `;

  // Provide the initial prompt with the projectId
  history.push({
    role: 'user',
    parts: [{
      text: `Analyze project "${projectId}" and give me an insight.`
    }]
  });
  let finalJsonString = null;
  while (iteration < MAX_ITERATIONS) {
    iteration++;
    const isLastIteration = iteration === MAX_ITERATIONS;

    // Force final output if we're at the limit
    if (isLastIteration) {
      history.push({
        role: 'user',
        parts: [{
          text: 'You have reached the maximum number of tool calls. You MUST now provide your final insight in the exact JSON format requested, without calling any more tools.'
        }]
      });
    }
    const configPayload = {
      model: 'gemini-flash-latest',
      contents: history,
      config: {
        systemInstruction,
        tools: isLastIteration ? undefined : geminiTools,
        responseMimeType: isLastIteration ? 'application/json' : undefined
      }
    };
    let response = {};
    let retries = 0;
    let rateLimitExhausted = false;
    while (true) {
      try {
        response = await ai.models.generateContent(configPayload);
        break; // Success
      } catch (err) {
        if (err.status === 429) {
          if (retries < 1) {
            retries++;
            let waitTime = 5000;
            const match = err.message?.match(/Please retry in ([\d.]+)s/);
            if (match) {
              waitTime = parseFloat(match[1]) * 1000 + 1000;
            }
            console.warn(`[Rate Limited] Waiting ${Math.round(waitTime / 1000)}s...`);
            await new Promise(r => setTimeout(r, waitTime));
          } else {
            console.warn('[Rate Limited] Exhausted retries, gracefully returning fallback.');
            rateLimitExhausted = true;
            break;
          }
        } else {
          throw err;
        }
      }
    }
    if (rateLimitExhausted) {
      finalJsonString = JSON.stringify({
        finding: "Your project is gaining traction, but we hit the Free Tier API rate limits.",
        evidence: "The Gemini API allows a limited number of requests per minute, which we exceeded.",
        suggestedAction: "Upgrade your API key in Google AI Studio, or wait a few minutes before trying again.",
        isFallback: true
      });
      break;
    }
    const functionCalls = response.functionCalls;
    if (!isLastIteration && functionCalls && functionCalls.length > 0) {
      const call = functionCalls[0];
      const callName = call.name || 'unknown';
      toolsUsed.push(callName);
      const modelParts = response.candidates?.[0]?.content?.parts || [{
        functionCall: call
      }];
      history.push({
        role: 'model',
        parts: modelParts
      });
      try {
        const result = await executeTool(callName, call.args);
        const responseData = Array.isArray(result) ? {
          data: result
        } : result;
        history.push({
          role: 'user',
          parts: [{
            functionResponse: {
              id: call.id,
              name: callName,
              response: responseData
            }
          }]
        });
      } catch (err) {
        history.push({
          role: 'user',
          parts: [{
            functionResponse: {
              id: call.id,
              name: callName,
              response: {
                error: err.message
              }
            }
          }]
        });
      }
    } else {
      // The LLM has finished its analysis or we forced it to stop
      finalJsonString = response.text;
      break;
    }
  }

  // Parse and validate the final JSON
  let finalData = {};
  try {
    console.log('Raw model output:', finalJsonString);
    const cleanedString = (finalJsonString || '{}').replace(/```json/g, '').replace(/```/g, '').trim();
    finalData = JSON.parse(cleanedString);

    // The model sometimes omits fields even when instructed not to.
    if (!finalData.finding) finalData.finding = 'Analysis completed successfully.';
    if (!finalData.evidence) finalData.evidence = 'Based on the tool execution results.';
    if (!finalData.suggestedAction) finalData.suggestedAction = 'Check the dashboard for details.';
  } catch (err) {
    // If the LLM failed to return valid JSON, return a fallback object.
    finalData = {
      finding: "Analysis completed but result was malformed.",
      evidence: "The AI agent failed to return a valid JSON structure.",
      suggestedAction: "Please try running the analysis again."
    };
  }

  // Inject the toolsUsed array for UI transparency
  finalData.toolsUsed = Array.from(new Set(toolsUsed));
  return finalData;
}