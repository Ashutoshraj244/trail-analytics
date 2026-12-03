import { Schema, model } from 'mongoose';

const InsightRunSchema = new Schema({
  projectId: { type: String, required: true, unique: true },
  nextRunAt: { type: Date, required: true, expires: 0 }
});

export const InsightRun = model('InsightRun', InsightRunSchema);
