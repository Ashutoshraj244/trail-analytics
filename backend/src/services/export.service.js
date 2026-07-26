import { Session } from '../models/Session.model';
import { Event } from '../models/Event.model';
function toCSV(rows) {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const escape = val => {
    const s = val === undefined || val === null ? '' : String(val);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map(h => escape(row[h])).join(','));
  }
  return lines.join('\n');
}
export const exportService = {
  async sessions(projectId, format) {
    const rows = await Session.find({
      projectId
    }).sort({
      startTime: -1
    }).limit(5000).lean();
    if (format === 'json') return {
      contentType: 'application/json',
      body: JSON.stringify(rows, null, 2)
    };
    return {
      contentType: 'text/csv',
      body: toCSV(rows)
    };
  },
  async events(projectId, format) {
    const rows = await Event.find({
      projectId
    }).sort({
      timestamp: -1
    }).limit(5000).lean();
    if (format === 'json') return {
      contentType: 'application/json',
      body: JSON.stringify(rows, null, 2)
    };
    return {
      contentType: 'text/csv',
      body: toCSV(rows)
    };
  }
};