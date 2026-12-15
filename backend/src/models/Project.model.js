import { Schema, model } from 'mongoose';

const schema = new Schema({
  _id: { type: String, required: true },
  ownerId: { type: Schema.Types.ObjectId, required: true },
  name: { type: String, required: true },
  websiteUrl: String,
  allowedOrigins: { type: [String], default: [] },
  analyticsVersion: { type: Number, default: 1 },
  archivedAt: Date
}, { timestamps: true });
schema.index({ ownerId: 1, archivedAt: 1 });
export const Project = model('Project', schema);
