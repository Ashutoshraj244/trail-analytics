import { readFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import { z } from 'zod';
import 'dotenv/config';
import { requireTransactionTopology } from '../src/config/projectIndexes';
import { Account } from '../src/models/Account.model';
import { Event } from '../src/models/Event.model';
import { Insight } from '../src/models/Insight.model';
import { Project } from '../src/models/Project.model';
import { Session } from '../src/models/Session.model';
import { User } from '../src/models/User.model';
import { projectIdSchema } from '../src/validators/common.validator';

const manifest = z.array(z.object({
  projectId: projectIdSchema, ownerEmail: z.string().trim().toLowerCase().email(),
  name: z.string().trim().min(1).max(100)
})).min(1).max(1000);

async function main() {
  const [path, flag] = process.argv.slice(2);
  if (!path || (flag && flag !== '--apply')) throw new Error('Usage: npm run migrate:projects -- manifest.json [--apply]');
  const entries = manifest.parse(JSON.parse(await readFile(path, 'utf8')));
  if (new Set(entries.map(entry => entry.projectId)).size !== entries.length) throw new Error('Repeated project in manifest');
  if (!process.env.MONGO_URI?.trim()) throw new Error('Set MONGO_URI explicitly to the database to migrate.');
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false });
  await requireTransactionTopology(mongoose.connection.db);
  const assignments = [];
  for (const { projectId, ownerEmail, name } of entries) {
    const owner = await Account.findOne({ email: ownerEmail, active: true }).select('_id').lean();
    if (!owner) throw new Error('A listed owner has no active account');
    const configured = await Project.findById(projectId).lean();
    if (configured && !configured.ownerId.equals(owner._id)) throw new Error('Existing owner conflicts with manifest');
    if (!configured) {
      const matches = await Promise.all([Event, Session, User, Insight].map(model => model.exists({ projectId })));
      if (!matches.some(Boolean)) throw new Error('A listed project has no legacy analytics');
    }
    assignments.push({ _id: projectId, ownerId: owner._id, name });
  }
  if (flag === '--apply') {
    await mongoose.connection.transaction(async session => {
      for (const assignment of assignments) {
        await Project.updateOne({ _id: assignment._id, ownerId: assignment.ownerId },
          { $setOnInsert: assignment }, { upsert: true, session });
      }
    });
  }
  console.log(flag === '--apply' ? 'Project assignments applied:' : 'Project assignments validated:', assignments.length);
}
main().catch(error => {
  console.error(error.name === 'ZodError' ? 'Invalid project migration manifest' : error.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
