// A small fixed-window rate limiter, held in memory.
//
// The login route is the one place where an attacker gets unlimited free
// guesses at something valuable, and bcrypt makes each guess cost the server
// real CPU. Without a limit, a laptop can work through a password list and
// slow the site down for everyone while it does.
//
// In memory means the counters reset when the process restarts and are not
// shared between processes. That is the right trade for a single-process
// project: a real deployment behind several workers would move this to Redis,
// but the shape of the middleware would not change.

const buckets = new Map();

// Old buckets are dropped on a timer rather than on every request, so a flood
// of unique addresses cannot make the cleanup itself the expensive part.
const SWEEP_EVERY = 5 * 60 * 1000;

const sweeper = setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}, SWEEP_EVERY);

// Without this the timer alone keeps the process alive after the server closes.
sweeper.unref?.();

/**
 * @param {object}  options
 * @param {number}  options.max       requests allowed inside the window
 * @param {number}  options.windowMs  how long the window lasts
 * @param {string}  options.message   what the caller is told when they exceed it
 */
function rateLimit({ max = 10, windowMs = 60_000, message = 'Too many requests. Wait a moment and try again.' } = {}) {
  return function limiter(req, res, next) {
    // req.ip is enough here. Behind a proxy it needs `app.set('trust proxy')`,
    // which server.js does only when TRUST_PROXY is set, so a spoofed
    // X-Forwarded-For cannot be used to dodge the limit by default.
    const key = `${req.ip}:${req.baseUrl}${req.path}`;
    const now = Date.now();

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;

    const remaining = Math.max(0, max - bucket.count);
    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(Math.ceil((bucket.resetAt - now) / 1000)));

    if (bucket.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
      return res.status(429).json({ error: message });
    }

    next();
  };
}

// A successful login should not spend one of the attempts, otherwise someone
// logging in and out legitimately walks into the limit meant for guessers.
function refund(req) {
  const key = `${req.ip}:${req.baseUrl}${req.path}`;
  const bucket = buckets.get(key);
  if (bucket && bucket.count > 0) bucket.count -= 1;
}

module.exports = { rateLimit, refund };
