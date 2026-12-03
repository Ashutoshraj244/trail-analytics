import { Session } from '../models/Session.model';
import { Event } from '../models/Event.model';
import { withActivityStatus } from '../repositories/session.repository';

const ROW_LIMIT = 5000;
const BYTE_LIMIT = 16 * 1024 * 1024;
const COMMON_COLUMNS = ['_id', 'projectId', 'sessionId', 'userId'];
const SESSION_COLUMNS = [...COMMON_COLUMNS, 'startTime', 'endTime', 'duration', 'pageViews', 'eventsCount',
  'entryPage', 'exitPage', 'browser', 'os', 'device', 'referrer', 'utm', 'isActive', 'createdAt', 'updatedAt'];
const EVENT_COLUMNS = [...COMMON_COLUMNS, 'eventId', 'eventType', 'pageUrl', 'timestamp', 'metadata', 'createdAt', 'updatedAt'];

function csvCell(value) {
  if (value == null) return '';
  let text;
  if (value instanceof Date) text = value.toISOString();
  else if (value._bsontype === 'ObjectId') text = String(value);
  else if (typeof value === 'object') text = JSON.stringify(value);
  else text = String(value);
  if (typeof value === 'string' && /^(?:\s*[=+@-]|[\t\r\n])/.test(text)) text = "'" + text;
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

async function encode(query, columns, format, mapRecord = record => record) {
  const json = format === 'json';
  const chunks = [json ? '[' : columns.join(',') + '\r\n'];
  let bytes = Buffer.byteLength(chunks[0]) + Number(json); // Reserve closing bracket.
  let count = 0;
  let truncated = false;
  const cursor = query.limit(ROW_LIMIT + 1).lean().cursor();
  try {
    for await (const record of cursor) {
      if (count === ROW_LIMIT) {
        truncated = true;
        break;
      }
      const row = mapRecord(record);
      const chunk = json
        ? (count ? ',' : '') + JSON.stringify(row)
        : columns.map(key => csvCell(row[key])).join(',') + '\r\n';
      bytes += Buffer.byteLength(chunk);
      if (bytes > BYTE_LIMIT) {
        truncated = true;
        break;
      }
      chunks.push(chunk);
      count++;
    }
  } finally {
    await cursor.close();
  }
  if (json) chunks.push(']');
  return {
    contentType: json ? 'application/json' : 'text/csv',
    body: chunks.join(''),
    truncated,
    rowLimit: ROW_LIMIT
  };
}

export const exportService = {
  sessions(projectId, format) {
    const now = Date.now();
    return encode(Session.find({ projectId }).sort({ startTime: -1, _id: -1 }),
      SESSION_COLUMNS, format, row => withActivityStatus(row, now));
  },
  events(projectId, format) {
    return encode(Event.find({ projectId }).sort({ timestamp: -1, _id: -1 }), EVENT_COLUMNS, format);
  }
};
