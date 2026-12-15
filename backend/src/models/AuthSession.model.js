import { Schema, model } from 'mongoose';

const schema = new Schema({
  _id: { type: String, required: true },
  accountId: { type: Schema.Types.ObjectId, required: true, index: true },
  expiresAt: { type: Date, required: true, expires: 0 },
  revokedAt: Date
}, { timestamps: { createdAt: true, updatedAt: false } });
export const AuthSession = model('AuthSession', schema);
