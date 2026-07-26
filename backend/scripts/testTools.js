"use strict";

var _mongoose = _interopRequireDefault(require("mongoose"));
var _dotenv = _interopRequireDefault(require("dotenv"));
var _path = _interopRequireDefault(require("path"));
var _agentTools = require("../src/services/agentTools");
function _interopRequireDefault(e) { return e && e.__esModule ? e : { default: e }; }
_dotenv.default.config({
  path: _path.default.join(__dirname, '../.env')
});
const PROJECT_ID = 'demo-project';
async function testTools() {
  if (!process.env.MONGO_URI) {
    console.error('Missing MONGO_URI');
    process.exit(1);
  }
  await _mongoose.default.connect(process.env.MONGO_URI);
  console.log('Connected to Database. Testing tools...\\n');
  try {
    console.log('--- Testing getFunnel ---');
    const funnelResult = await (0, _agentTools.executeTool)('getFunnel', {
      projectId: PROJECT_ID,
      steps: ['/', '/pricing'],
      days: 30
    });
    console.log(JSON.stringify(funnelResult, null, 2));
    console.log('\\n');
    console.log('--- Testing getRetention ---');
    const retentionResult = await (0, _agentTools.executeTool)('getRetention', {
      projectId: PROJECT_ID
    });
    console.log(JSON.stringify(retentionResult, null, 2));
    console.log('\\n');
    console.log('--- Testing getPageStats ---');
    const pageStatsResult = await (0, _agentTools.executeTool)('getPageStats', {
      projectId: PROJECT_ID,
      days: 7
    });
    console.log(JSON.stringify(pageStatsResult, null, 2));
    console.log('\\n');
    console.log('--- Testing getHeatmapSummary ---');
    const heatmapResult = await (0, _agentTools.executeTool)('getHeatmapSummary', {
      projectId: PROJECT_ID,
      pageUrl: '/'
    });
    console.log(`Found ${heatmapResult.totalClicks} clicks for ${heatmapResult.pageUrl}. showing top 3 points:`);
    console.log(JSON.stringify(heatmapResult.points.slice(0, 3), null, 2));
  } catch (err) {
    console.error('Error executing tools:', err);
  } finally {
    await _mongoose.default.disconnect();
    console.log('\\nDisconnected from Database');
  }
}
testTools();