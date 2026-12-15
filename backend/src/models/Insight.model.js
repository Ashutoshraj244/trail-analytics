import mongoose, { Schema } from 'mongoose';
const InsightSchema = new Schema({
  projectId: {
    type: String,
    required: true,
    index: true
  },
  jobId: { type: Schema.Types.ObjectId, unique: true, sparse: true },
  finding: {
    type: String,
    required: true
  },
  evidence: {
    type: String,
    required: true
  },
  suggestedAction: {
    type: String,
    required: true
  },
  toolsUsed: {
    type: [String],
    default: []
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});
export const Insight = mongoose.model('Insight', InsightSchema);