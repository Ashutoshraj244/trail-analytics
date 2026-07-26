/* Minimal leveled logger. Swap for pino/winston if you need structured logs in prod. */
const isDev = process.env.NODE_ENV !== 'production';
export const logger = {
  info: (...args) => console.log('[info]', ...args),
  warn: (...args) => console.warn('[warn]', ...args),
  error: (...args) => console.error('[error]', ...args),
  debug: (...args) => {
    if (isDev) console.debug('[debug]', ...args);
  }
};