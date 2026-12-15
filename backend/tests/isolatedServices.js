// The Redis integration suite opts in separately through TRAIL_TEST_REDIS_URL.
Object.assign(process.env, {
  REDIS_URL: '', CACHE_REDIS_URL: '', RATE_LIMIT_REDIS_URL: '', QUEUE_REDIS_URL: '',
  REDIS_PREFIX: 'trail-test',
  GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '', GOOGLE_REDIRECT_URI: '',
  GEMINI_API_KEY: '', INSIGHTS_ENABLED: 'false'
});
