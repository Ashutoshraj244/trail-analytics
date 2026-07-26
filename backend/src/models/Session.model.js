import { Schema, model } from 'mongoose';
const SessionSchema = new Schema({
  sessionId: {
    type: String,
    required: true,
    unique: true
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
SessionSchema.index({
  projectId: 1,
  startTime: -1
});
SessionSchema.index({
  projectId: 1,
  isActive: 1
});
export const Session = model('Session', SessionSchema);