"use strict";

var _genai = require("@google/genai");
var _dotenv = _interopRequireDefault(require("dotenv"));
var _path = _interopRequireDefault(require("path"));
function _interopRequireDefault(e) { return e && e.__esModule ? e : { default: e }; }
_dotenv.default.config({
  path: _path.default.join(__dirname, '../.env')
});
if (!process.env.GEMINI_API_KEY) {
  console.error("Missing GEMINI_API_KEY in .env");
  process.exit(1);
}

// Initialize the Gemini client
const ai = new _genai.GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

// ---------------------------------------------------------
// 1. DUMMY TOOL DEFINITION
// ---------------------------------------------------------
const dummyTool = {
  name: 'getDummyStats',
  description: 'Gets dummy statistics for a project',
  parameters: {
    type: 'OBJECT',
    properties: {
      projectId: {
        type: 'STRING'
      }
    },
    required: ['projectId']
  },
  // This is the actual function that runs when the LLM asks for 'getDummyStats'
  execute: async args => {
    console.log(`[Tool Execution] getDummyStats called with:`, args);
    return {
      totalViews: 5000,
      dropoffRate: '45%',
      mostViewedPage: '/pricing'
    };
  }
};

// We wrap our tool in the format Gemini expects
const geminiTools = [{
  functionDeclarations: [{
    name: dummyTool.name,
    description: dummyTool.description,
    parameters: dummyTool.parameters
  }]
}];

// ---------------------------------------------------------
// 2. THE AGENT ORCHESTRATOR LOOP
// ---------------------------------------------------------
async function runToyAgent() {
  console.log("Starting Toy Agent Loop...\\n");
  const MAX_ITERATIONS = 5;
  let iteration = 0;

  // We maintain a history of the conversation so the LLM remembers previous steps
  const history = [];

  // The initial prompt asking for structured JSON
  const systemInstruction = `
    You are an analytics AI. Analyze the project using the tools provided.
    You MUST return your final answer as a raw JSON object matching this schema exactly (no markdown formatting, no \`\`\`json blocks):
    {
      "finding": "string, the single most significant pattern found",
      "evidence": "string, the specific metric(s) that support it",
      "suggestedAction": "string, what the user should investigate/try next",
      "toolsUsed": ["string", "names of tools called"]
    }
  `;

  // Start the conversation
  history.push({
    role: 'user',
    parts: [{
      text: 'Analyze project "demo-project-123" and give me an insight.'
    }]
  });
  let finalJsonString = null;
  const toolsUsed = [];
  while (iteration < MAX_ITERATIONS) {
    iteration++;
    console.log(`--- Iteration ${iteration} ---`);

    // Call the model with the current history and available tools
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: history,
      config: {
        systemInstruction,
        tools: geminiTools
        // We do not enforce responseMimeType here yet because it might interfere with tool calls in some older SDK versions, 
        // but the prompt explicitly requests JSON.
      }
    });
    const functionCalls = response.functionCalls;

    // SCENARIO A: The LLM wants to call a tool to get more data
    if (functionCalls && functionCalls.length > 0) {
      const call = functionCalls[0];
      const callName = call.name || 'unknown';
      console.log(`[LLM Decision] Requesting tool: ${callName}`);
      toolsUsed.push(callName);

      // Add the model's tool-call request to the history
      history.push({
        role: 'model',
        parts: [{
          functionCall: {
            name: callName,
            args: call.args
          }
        }]
      });

      // Execute the tool locally
      let result;
      if (callName === dummyTool.name) {
        result = await dummyTool.execute(call.args);
      } else {
        result = {
          error: 'Unknown tool'
        };
      }

      // Feed the result back to the LLM so it can read it in the next loop iteration
      history.push({
        role: 'user',
        parts: [{
          functionResponse: {
            name: callName,
            response: result
          }
        }]
      });
      console.log(`[LLM Decision] Sent data back to LLM, looping again...\\n`);
    }
    // SCENARIO B: The LLM has finished its analysis and is giving us the final text/JSON
    else {
      console.log(`[LLM Decision] Finished! Returning final answer.\\n`);
      finalJsonString = response.text;
      break;
    }
  }
  if (iteration >= MAX_ITERATIONS) {
    console.log(`[Warning] Hit maximum iterations (${MAX_ITERATIONS}). Forcing stop.`);
  }

  // ---------------------------------------------------------
  // 3. PARSING THE OUTPUT
  // ---------------------------------------------------------
  console.log("--- FINAL OUTPUT ---");
  try {
    // Strip markdown blocks if the LLM hallucinated them despite instructions
    const cleanedString = (finalJsonString || '{}').replace(/```json/g, '').replace(/```/g, '').trim();
    const finalData = JSON.parse(cleanedString);

    // Inject the toolsUsed array for transparency
    finalData.toolsUsed = Array.from(new Set(toolsUsed));
    console.log(JSON.stringify(finalData, null, 2));
  } catch (err) {
    console.error("Failed to parse JSON. Raw output was:", finalJsonString);
    // In a real app, we would implement the 1-retry logic here
  }
}
runToyAgent().catch(console.error);