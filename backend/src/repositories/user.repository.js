import { User } from '../models/User.model';
export const userRepository = {
  // Atomic upsert: creates the user on first sighting, otherwise just
  // bumps lastSeen and fills in device info we didn't have yet.
  async touchUser(userId, projectId, timestamp, device = {}) {
    const cleanDevice = Object.fromEntries(Object.entries(device).filter(([, v]) => v !== undefined && v !== null && v !== ''));
    return User.findOneAndUpdate({
      userId,
      projectId
    }, {
      $setOnInsert: {
        firstSeen: timestamp,
        isReturning: false
      },
      $set: {
        lastSeen: timestamp,
        ...cleanDevice
      }
    }, {
      upsert: true,
      new: true
    });
  },
  async markReturning(userId, projectId) {
    return User.updateOne({
      userId,
      projectId
    }, {
      $set: {
        isReturning: true
      }
    });
  },
  async incrementSessionCount(userId, projectId) {
    return User.updateOne({
      userId,
      projectId
    }, {
      $inc: {
        totalSessions: 1
      }
    });
  },
  async list(projectId, page, limit, search) {
    const filter = {
      projectId
    };
    if (search) {
      filter.userId = {
        $regex: search,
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
  },
  async findOne(userId, projectId) {
    return User.findOne({
      userId,
      projectId
    }).lean();
  }
};