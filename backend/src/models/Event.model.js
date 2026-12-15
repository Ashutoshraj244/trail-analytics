import { Schema, model } from 'mongoose';

// The SDK emits these automatically; Analytics.track() can also send
// arbitrary custom event names, so this is documentation, not a constraint.

const EventSchema = new Schema({
  eventId: {
    type: String,
    required: true
  },
  projectId: {
    type: String,
    required: true,
    index: true
  },
  sessionId: {
    type: String,
    required: true,
    index: true
  },
  userId: {
    type: String,
    required: true,
    index: true
  },
  eventType: {
    type: String,
    required: true,
    index: true
  },
  pageUrl: {
    type: String,
    required: true,
    index: true
  },
  timestamp: {
    type: Date,
    required: true,
    index: true
  },
  metadata: {
    type: Schema.Types.Mixed,
    default: {}
  }
}, {
  timestamps: true
});
EventSchema.index({ projectId: 1, eventId: 1 }, { unique: true });
EventSchema.index({
  projectId: 1,
  timestamp: -1
});
EventSchema.index({
  projectId: 1,
  pageUrl: 1,
  eventType: 1
});
EventSchema.index({
  projectId: 1,
  sessionId: 1,
  timestamp: 1,
  eventId: 1
});
export const Event = model('Event', EventSchema);