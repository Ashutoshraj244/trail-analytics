import { Schema, model } from 'mongoose';

const schema = new Schema({
  projectId: { type: String, required: true },
  accountId: { type: Schema.Types.ObjectId, required: true },
  status: { type: String, enum: ['queued', 'running', 'completed', 'failed'], default: 'queued' },
  active: { type: Boolean, default: true },
  attempts: { type: Number, default: 0 },
  dispatchAt: { type: Date, required: true },
  leaseUntil: Date,
  runToken: String,
  error: String,
  finishedAt: Date,
  expiresAt: { type: Date, expires: 0 }
}, { timestamps: true });
schema.index({ projectId: 1, active: 1 }, { unique: true, partialFilterExpression: { active: true } });
schema.index({ projectId: 1, createdAt: -1 });
schema.index({ active: 1, dispatchAt: 1 });
export const InsightJob = model('InsightJob', schema);
