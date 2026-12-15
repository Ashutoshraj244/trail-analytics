import { Schema, model } from 'mongoose';

const schema = new Schema({
  email: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  picture: String,
  emailVerified: { type: Boolean, default: false },
  passwordHash: { type: String, select: false },
  googleSubject: { type: String, select: false },
  active: { type: Boolean, default: true }
}, { timestamps: true });
schema.index({ googleSubject: 1 }, { unique: true, partialFilterExpression: { googleSubject: { $type: 'string' } } });
export const Account = model('Account', schema);
