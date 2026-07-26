"use strict";

var _genai = require("@google/genai");
var dotenv = _interopRequireWildcard(require("dotenv"));
function _interopRequireWildcard(e, t) { if ("function" == typeof WeakMap) var r = new WeakMap(), n = new WeakMap(); return (_interopRequireWildcard = function (e, t) { if (!t && e && e.__esModule) return e; var o, i, f = { __proto__: null, default: e }; if (null === e || "object" != typeof e && "function" != typeof e) return f; if (o = t ? n : r) { if (o.has(e)) return o.get(e); o.set(e, f); } for (const t in e) "default" !== t && {}.hasOwnProperty.call(e, t) && ((i = (o = Object.defineProperty) && Object.getOwnPropertyDescriptor(e, t)) && (i.get || i.set) ? o(f, t, i) : f[t] = e[t]); return f; })(e, t); }
dotenv.config();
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