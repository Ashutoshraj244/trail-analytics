import { Schema, model } from 'mongoose';

export const OAuthAttempt = model('OAuthAttempt', new Schema({
  _id: { type: String, required: true },
  nonce: { type: String, required: true },
  verifier: { type: String, required: true },
  expiresAt: { type: Date, required: true, expires: 0 }
}));
