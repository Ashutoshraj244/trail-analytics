"use strict";

var _genai = require("@google/genai");
require('dotenv/config');
async function run() {
  const ai = new _genai.GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
  });
  const history = [{
    role: 'user',
    parts: [{
      text: 'Get weather in SF'
    }]
  }];
  const response = await ai.models.generateContent({
    model: 'gemini-flash-latest',
    contents: history,
    config: {
      tools: [{
        functionDeclarations: [{
          name: 'getWeather',
          description: 'Gets weather',
          parameters: {
            type: 'OBJECT',
            properties: {
              location: {
                type: 'STRING'
              }
            }
          }
        }]
      }]
    }
  });
  const call = response.functionCalls[0];
  console.log('CALL ID:', call.id);
  history.push({
    role: 'model',
    parts: [{
      functionCall: call
    }]
  });
  history.push({
    role: 'user',
    parts: [{
      functionResponse: {
        id: call.id,
        name: call.name,
        response: {
          temp: 72
        }
      }
    }]
  });
  const res2 = await ai.models.generateContent({
    model: 'gemini-flash-latest',
    contents: history
  });
  console.log('FINAL TEXT:', res2.text);
}
run().catch(console.error);