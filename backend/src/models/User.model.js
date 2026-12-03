import { Schema, model } from 'mongoose';
const UserSchema = new Schema({
  userId: {
    type: String,
    required: true
  },
  projectId: {
    type: String,
    required: true,
    index: true
  },
  firstSeen: {
    type: Date,
    required: true
  },
  lastSeen: {
    type: Date,
    required: true
  },
  deviceObservedAt: { type: Map, of: Date, select: false },
  browser: String,
  os: String,
  device: String,
  screenSize: String,
  language: String,
  timezone: String,
  totalSessions: {
    type: Number,
    default: 0
  },
  isReturning: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});
UserSchema.index({
  userId: 1,
  projectId: 1
}, {
  unique: true
});
UserSchema.index({
  projectId: 1,
  lastSeen: -1
});
export const User = model('User', UserSchema);