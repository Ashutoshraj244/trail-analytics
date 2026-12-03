import mongoose from 'mongoose';
import { env } from './env';
import { prepareIndexes, requireTransactionTopology } from './projectIndexes';

export async function connectDB() {
  mongoose.set('strictQuery', true);
  try {
    await mongoose.connect(env.mongoUri, { autoIndex: false, autoCreate: false });
  } catch {
    throw new Error('MongoDB connection failed. Check MONGO_URI and database reachability.');
  }
  await requireTransactionTopology(mongoose.connection.db);
  await prepareIndexes(mongoose.connection.db);
  console.log('[db] connected and indexes ready');
  mongoose.connection.on('disconnected', () => {
    console.warn('[db] disconnected');
  });
}
