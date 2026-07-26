import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { User } from '../src/models/User.model';
import { Session } from '../src/models/Session.model';
import { Event } from '../src/models/Event.model';

dotenv.config({ path: path.join(__dirname, '../.env') });

const PROJECT_ID = 'demo-project';

const browsers = ['Chrome', 'Safari', 'Firefox', 'Edge'];
const os = ['Windows', 'macOS', 'iOS', 'Android'];
const devices = ['desktop', 'mobile', 'tablet'];
const pages = ['/', '/pricing', '/about', '/checkout', '/blog'];
const eventTypes = ['page_view', 'click', 'scroll_depth', 'performance', 'rage_click', 'dead_click'];

const randomItem = (arr: any[]) => arr[Math.floor(Math.random() * arr.length)];
const randomInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
const uuid = () => Math.random().toString(36).substring(2) + Date.now().toString(36);

const generateDummyData = async () => {
  if (!process.env.MONGO_URI) {
    console.error('Missing MONGO_URI');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to DB');

  // Clear existing
  await User.deleteMany({ projectId: PROJECT_ID });
  await Session.deleteMany({ projectId: PROJECT_ID });
  await Event.deleteMany({ projectId: PROJECT_ID });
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
      isReturning: Math.random() > 0.5,
    });
  }

  await User.insertMany(users);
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
        isActive: false,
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
          timestamp: new Date(currentEventTime),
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
            metadata: { x: randomInt(100, 1000), y: randomInt(100, 800), viewportWidth: 1200 },
          });
        }
      }
    }
  }

  await Session.insertMany(sessions);
  console.log('Inserted Sessions');

  await Event.insertMany(events);
  console.log('Inserted Events');

  await mongoose.disconnect();
  console.log('Done');
};

generateDummyData().catch(console.error);
