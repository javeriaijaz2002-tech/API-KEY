const { TIERS } = require('../config/tiers');

// In-memory fixed-window rate limiter keyed by API key id. Sufficient for a
// single-process MVP; a multi-instance deployment should replace this with
// a shared store (e.g. Redis) so limits are enforced consistently across
// instances. Documented as a follow-up in PROGRESS.md.
const windows = new Map();

function currentMinuteBucket() {
  return Math.floor(Date.now() / 60000);
}

function currentDayBucket() {
  return Math.floor(Date.now() / 86400000);
}

function checkAndConsume(apiKey) {
  const limits = TIERS[apiKey.tier];
  const minuteBucket = currentMinuteBucket();
  const dayBucket = currentDayBucket();

  let entry = windows.get(apiKey.id);
  if (!entry) {
    entry = { minuteBucket, minuteCount: 0, dayBucket, dayCount: 0 };
  }
  if (entry.minuteBucket !== minuteBucket) {
    entry.minuteBucket = minuteBucket;
    entry.minuteCount = 0;
  }
  if (entry.dayBucket !== dayBucket) {
    entry.dayBucket = dayBucket;
    entry.dayCount = 0;
  }

  if (entry.minuteCount >= limits.requestsPerMinute) {
    return { allowed: false, reason: 'per-minute rate limit exceeded', limits };
  }
  if (entry.dayCount >= limits.requestsPerDay) {
    return { allowed: false, reason: 'per-day rate limit exceeded', limits };
  }

  entry.minuteCount += 1;
  entry.dayCount += 1;
  windows.set(apiKey.id, entry);

  return { allowed: true, limits };
}

function rateLimitByTier(req, res, next) {
  const apiKey = req.apiKey;
  const result = checkAndConsume(apiKey);

  res.set('X-RateLimit-Limit-Minute', String(result.limits.requestsPerMinute));
  res.set('X-RateLimit-Limit-Day', String(result.limits.requestsPerDay));

  if (!result.allowed) {
    return res.status(429).json({ error: `Rate limit exceeded: ${result.reason}` });
  }
  next();
}

module.exports = { rateLimitByTier, _windows: windows };
