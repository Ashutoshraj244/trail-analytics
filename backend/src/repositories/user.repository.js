import { escapeRegExp } from '../utils/escapeRegExp';
import { User } from '../models/User.model';
export const userRepository = {
  async applyEvent(event, newSession, transaction) {
    const { userId, projectId, timestamp, metadata } = event;
    const identity = { userId, projectId };
    const user = await User.findOne(identity).select('+deviceObservedAt').session(transaction).lean();
    const fields = {};
    for (const key of ['browser', 'os', 'device', 'screenSize', 'language', 'timezone']) {
      if (typeof metadata[key] !== 'string' || !metadata[key]) continue;
      // Older records have no per-field timestamp. Keep their values when an older event arrives.
      const observedAt = user?.deviceObservedAt?.[key] ?? (user?.[key] ? user.lastSeen : null);
      if (!observedAt || timestamp >= observedAt) {
        fields[key] = metadata[key];
        fields['deviceObservedAt.' + key] = timestamp;
      }
    }
    if (newSession && (user?.totalSessions ?? 0) > 0) fields.isReturning = true;
    await User.updateOne(identity, {
      $min: { firstSeen: timestamp },
      $max: { lastSeen: timestamp },
      $inc: { totalSessions: Number(newSession) },
      $set: fields
    }, { upsert: true, session: transaction });
  },
  async findOne(userId, projectId) {
    return User.findOne({ userId, projectId }).lean();
  },
  async list(projectId, page, limit, search) {
    const filter = {
      projectId
    };
    if (search) {
      filter.userId = {
        $regex: escapeRegExp(search),
        $options: 'i'
      };
    }
    const [items, total] = await Promise.all([User.find(filter).sort({
      lastSeen: -1
    }).skip((page - 1) * limit).limit(limit).lean(), User.countDocuments(filter)]);
    return {
      items,
      total
    };
  }
};
