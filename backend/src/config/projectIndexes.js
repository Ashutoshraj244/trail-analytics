import { InsightJob } from '../models/InsightJob.model';
import { Project } from '../models/Project.model';
import { OAuthAttempt } from '../models/OAuthAttempt.model';
import { AuthSession } from '../models/AuthSession.model';
import { Account } from '../models/Account.model';
import { Event } from '../models/Event.model';
import { Session } from '../models/Session.model';
import { User } from '../models/User.model';
import { Insight } from '../models/Insight.model';
import { InsightRun } from '../models/InsightRun.model';

const scopedModels = [
  { model: Event, id: 'eventId' },
  { model: Session, id: 'sessionId' }
];

async function legacyIndexes(database, model, id) {
  try {
    const indexes = await database.collection(model.collection.name).listIndexes().toArray();
    return indexes.filter(index => index.unique && Object.keys(index.key).length === 1 && index.key[id] === 1);
  } catch (error) {
    if (error.code === 26) return []; // collection does not exist yet
    throw error;
  }
}

export async function requireTransactionTopology(database) {
  const topology = await database.admin().command({ hello: 1 });
  if (!topology.setName && topology.msg !== 'isdbgrid') {
    throw new Error('Ingestion requires a MongoDB replica set or sharded cluster.');
  }
}

export async function prepareIndexes(database) {
  for (const { model, id } of scopedModels) {
    if ((await legacyIndexes(database, model, id)).length) {
      throw new Error('Legacy global identifiers found. Follow the documented project index migration before startup.');
    }
  }
  for (const model of [Event, Session, User, Insight, InsightRun, Account, AuthSession, OAuthAttempt, Project, InsightJob]) {
    await model.createIndexes();
  }
}

export async function migrateProjectIndexes(database) {
  await requireTransactionTopology(database);
  // Build all replacements before removing any legacy constraint.
  for (const { model, id } of scopedModels) {
    await database.collection(model.collection.name).createIndex({ projectId: 1, [id]: 1 }, { unique: true });
  }
  for (const { model, id } of scopedModels) {
    const collection = database.collection(model.collection.name);
    for (const index of await legacyIndexes(database, model, id)) {
      await collection.dropIndex(index.name);
    }
  }
}
