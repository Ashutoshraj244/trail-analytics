import mongoose from 'mongoose';
import 'dotenv/config';
import { migrateProjectIndexes } from '../src/config/projectIndexes';

async function main() {
  try {
    if (!process.env.MONGO_URI?.trim()) {
      console.error('Set MONGO_URI explicitly to the database to migrate.');
      process.exitCode = 1;
      return;
    }
    await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false });
    await migrateProjectIndexes(mongoose.connection.db);
    console.log('Project-scoped session and event indexes are ready.');
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error('Index migration failed. Verify the target, replica-set topology and index privileges.', { name: error.name, code: error.code });
  process.exitCode = 1;
});
