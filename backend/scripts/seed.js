"use strict";

var _mongoose = _interopRequireDefault(require("mongoose"));
var _dotenv = _interopRequireDefault(require("dotenv"));
var _path = _interopRequireDefault(require("path"));
var _User = require("../src/models/User.model");
var _Session = require("../src/models/Session.model");
var _Event = require("../src/models/Event.model");
var _Project = require("../src/models/Project.model");
function _interopRequireDefault(e) { return e && e.__esModule ? e : { default: e }; }
_dotenv.default.config({
  path: _path.default.join(__dirname, '../.env')
});
const PROJECT_ID = 'demo-project';
const browsers = ['Chrome', 'Safari', 'Firefox', 'Edge'];
const os = ['Windows', 'macOS', 'iOS', 'Android'];
const devices = ['desktop', 'mobile', 'tablet'];
const pages = ['/', '/pricing', '/about', '/checkout', '/blog'];
const randomItem = arr => arr[Math.floor(Math.random() * arr.length)];
const randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const uuid = () => Math.random().toString(36).substring(2) + Date.now().toString(36);
const generateDummyData = async () => {
  if (!process.env.MONGO_URI) {
    console.error('Missing MONGO_URI');
    process.exit(1);
  }
  await _mongoose.default.connect(process.env.MONGO_URI);
  console.log('Connected to DB');

  const configured = await _Project.Project.exists({ _id: PROJECT_ID, archivedAt: null });
  if (!configured) throw new Error('The demo project must be assigned before seeding');
  const existing = await Promise.all([_User.User, _Session.Session, _Event.Event].map(model =>
    model.exists({ projectId: PROJECT_ID })
  ));
  if (existing.some(Boolean) && !process.argv.includes('--replace-demo')) {
    throw new Error('Demo analytics already exist. Use --replace-demo only for disposable data.');
  }

  // Replace only the explicitly selected demo data.
  await _User.User.deleteMany({
    projectId: PROJECT_ID
  });
  await _Session.Session.deleteMany({
    projectId: PROJECT_ID
  });
  await _Event.Event.deleteMany({
    projectId: PROJECT_ID
  });
  console.log('Cleared existing data');
  const now = Date.now();
  const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
  const users = [];
  for (let i = 0; i < 50; i++) {
    users.push({
      userId: uuid(),
      projectId: PROJECT_ID,
      firstSeen: new Date(randomInt(thirtyDaysAgo, now)),
      lastSeen: new Date(now),
      browser: randomItem(browsers),
      os: randomItem(os),
      device: randomItem(devices),
      screenSize: '1920x1080',
      totalSessions: randomInt(1, 10),
      isReturning: Math.random() > 0.5
    });
  }
  await _User.User.insertMany(users);
  console.log('Inserted Users');
  const sessions = [];
  const events = [];
  for (const user of users) {
    for (let i = 0; i < user.totalSessions; i++) {
      const startTime = new Date(randomInt(user.firstSeen.getTime(), now));
      const endTime = new Date(startTime.getTime() + randomInt(60000, 1800000)); // 1-30 mins
      const sessionId = uuid();
      const pageViewsCount = randomInt(1, 5);
      sessions.push({
        sessionId,
        projectId: PROJECT_ID,
        userId: user.userId,
        startTime,
        endTime,
        duration: Math.round((endTime.getTime() - startTime.getTime()) / 1000),
        pageViews: pageViewsCount,
        eventsCount: randomInt(5, 50),
        entryPage: randomItem(pages),
        exitPage: randomItem(pages),
        browser: user.browser,
        os: user.os,
        device: user.device,
        isActive: false
      });

      // Generate some events
      let currentEventTime = startTime.getTime();
      for (let e = 0; e < pageViewsCount; e++) {
        const page = randomItem(pages);
        // page_view
        events.push({
          eventId: uuid(),
          projectId: PROJECT_ID,
          sessionId,
          userId: user.userId,
          eventType: 'page_view',
          pageUrl: page,
          timestamp: new Date(currentEventTime)
        });

        // clicks
        const clicksCount = randomInt(0, 10);
        for (let c = 0; c < clicksCount; c++) {
          currentEventTime += randomInt(1000, 15000); // Wait 1-15s before clicking
          events.push({
            eventId: uuid(),
            projectId: PROJECT_ID,
            sessionId,
            userId: user.userId,
            eventType: 'click',
            pageUrl: page,
            timestamp: new Date(currentEventTime),
            metadata: {
              x: randomInt(100, 1000),
              y: randomInt(100, 800),
              viewportWidth: 1200
            }
          });
        }
      }
    }
  }
  await _Session.Session.insertMany(sessions);
  console.log('Inserted Sessions');
  await _Event.Event.insertMany(events);
  console.log('Inserted Events');
  await _Project.Project.updateOne({ _id: PROJECT_ID }, { $inc: { analyticsVersion: 1 } });
  await _mongoose.default.disconnect();
  console.log('Done');
};
generateDummyData().catch(async error => {
  console.error(error.message);
  await _mongoose.default.disconnect();
  process.exitCode = 1;
});