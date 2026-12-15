import { Schema, model } from 'mongoose';
const SessionSchema = new Schema({
  sessionId: {
    type: String,
    required: true
  },
  projectId: {
    type: String,
    required: true,
    index: true
  },
  userId: {
    type: String,
    required: true,
    index: true
  },
  startTime: {
    type: Date,
    required: true
  },
  endTime: Date,
  duration: {
    type: Number,
    default: 0
  },
  pageViews: {
    type: Number,
    default: 0
  },
  eventsCount: {
    type: Number,
    default: 0
  },
  entryPage: String,
  exitPage: String,
  exitPageAt: Date,
  sessionStartAt: Date,
  browser: String,
  os: String,
  device: String,
  referrer: String,
  utm: {
    source: String,
    medium: String,
    campaign: String,
    term: String,
    content: String
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});
SessionSchema.index({ projectId: 1, userId: 1, startTime: 1 });
SessionSchema.index({ projectId: 1, sessionId: 1 }, { unique: true });
SessionSchema.index({
  projectId: 1,
  startTime: -1
});
SessionSchema.index({
  projectId: 1,
  isActive: 1,
  endTime: -1
});
export const Session = model('Session', SessionSchema);