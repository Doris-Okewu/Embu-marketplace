// Embu Marketplace server entry point.
// Serves the static frontend from /public and the JSON API from /api.

const express = require('express');
const session = require('express-session');
const path = require('path');

const db = require('./db/database');
const authRoutes = require('./routes/auth');
const listingRoutes = require('./routes/listings');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const PRODUCTION = process.env.NODE_ENV === 'production';

// Only trust X-Forwarded-For when something is actually in front of us. Left on
// by default, anyone could set that header themselves and req.ip would believe
// it, which would hand them a way around the rate limiter.
//
// On Vercel there always is something in front, and it is safe to trust: the
// edge terminates TLS and overwrites the X-Forwarded-* headers rather than
// passing on whatever the client sent. Trusting it is also not optional there.
// The session cookie is `secure` in production, and express-session refuses to
// set a secure cookie when req.secure is false -- which is what it is behind a
// proxy that has not been trusted. The symptom is a login that returns 200 with
// no Set-Cookie at all, and a site where nobody can stay logged in.
if (process.env.TRUST_PROXY || process.env.VERCEL) app.set('trust proxy', 1);

// Express advertises itself in a response header by default. Nothing needs to
// know which framework this is.
app.disable('x-powered-by');

// ---------------------------------------------------------------- security

// Four headers, set by hand rather than by pulling in helmet, so that what
// each one does is visible in the file that sets it.
app.use((req, res, next) => {
  // Do not let a browser guess that a .txt is really a script.
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // Refuse to be embedded in a frame, which is what clickjacking needs.
  res.setHeader('X-Frame-Options', 'DENY');
  // Send the origin to other sites, never the full path someone was reading.
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  // Turn off APIs the site never asks for, so an injected script cannot either.
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  next();
});

// The pages use inline style attributes and Google Fonts, so style-src has to
// allow both. Scripts are files only: 'self' with no unsafe-inline means an
// injected <script> tag will not run even if one ever got into the HTML.
app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    // Uploaded photos are served from Vercel Blob, which is a different
    // origin, so 'self' alone would block every farmer's own picture.
    "img-src 'self' data: blob: https://*.public.blob.vercel-storage.com",
    "connect-src 'self'",
    "form-action 'self'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
  ].join('; '));
  next();
});

// ---------------------------------------------------------------- parsing

// An explicit ceiling. The forms send a few hundred bytes; photos arrive as
// multipart and are capped separately by multer.
app.use(express.json({ limit: '64kb' }));
app.use(express.urlencoded({ extended: true, limit: '64kb' }));

// ---------------------------------------------------------------- sessions

// A default secret is fine on a laptop and dangerous anywhere else, because
// anyone who knows it can forge a session cookie. Refuse to start in
// production rather than run with a secret that is printed in the source.
const SESSION_SECRET = process.env.SESSION_SECRET || 'change-this-before-you-deploy';
if (PRODUCTION && SESSION_SECRET === 'change-this-before-you-deploy') {
  console.error('Set SESSION_SECRET before running with NODE_ENV=production.');
  process.exit(1);
}
if (!process.env.SESSION_SECRET) {
  console.warn('SESSION_SECRET is not set. Using the development default.');
}

// Sessions live in Postgres, not in the process. The default MemoryStore
// keeps them in one container's RAM, which on a serverless platform means a
// login is lost the moment the next request lands on a different instance.
const PgSession = require('connect-pg-simple')(session);

app.use(session({
  store: new PgSession({
    pool: db.pool,
    tableName: 'session',
    createTableIfMissing: true,
    // Expired rows are swept occasionally rather than on every request.
    pruneSessionInterval: 60 * 15,
  }),
  name: 'embu.sid',           // not the default connect.sid, which names the stack
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,   // no cookie until there is something to remember
  rolling: true,              // a week of inactivity, not a week from first login
  cookie: {
    maxAge: 1000 * 60 * 60 * 24 * 7, // one week
    httpOnly: true,           // JavaScript cannot read it, so XSS cannot steal it
    sameSite: 'lax',          // not sent on cross-site POSTs, which blocks CSRF
    secure: PRODUCTION,       // HTTPS only once deployed
  },
}));

// ---------------------------------------------------------------- logging

// One line per API call: method, path, status, and how long it took. Static
// files are skipped, otherwise every page load buries the API calls under a
// dozen lines about CSS and photographs.
app.use((req, res, next) => {
  if (!req.path.startsWith('/api/')) return next();

  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${ms.toFixed(1)}ms`);
  });
  next();
});

// ---------------------------------------------------------------- routes

// Static frontend. The HTML is revalidated every time so a deploy is picked up
// straight away; the fingerprinted-by-nature files (photos, uploads) can sit in
// the browser cache for a day.
app.use(express.static(path.join(__dirname, 'public'), {
  etag: true,
  maxAge: PRODUCTION ? '1d' : 0,
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
  },
}));

// A cheap endpoint for a uptime check or a deploy script to poll.
app.get('/api/health', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ ok: true, database: 'postgres', uptime: Math.round(process.uptime()) });
  } catch (err) {
    // A health check that says ok while the database is unreachable is worse
    // than no health check, because a deploy script will believe it.
    console.error('Health check failed:', err.message);
    res.status(503).json({ ok: false, database: 'unreachable' });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/listings', listingRoutes);

// Anything else that is not an API call gets the 404 page.
app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'No such endpoint.' });
  }
  res.status(404).sendFile(path.join(__dirname, 'public', '404.html'));
});

// ---------------------------------------------------------------- errors

// One place to catch thrown errors, including multer upload rejections.
//
// The status matters. An earlier version answered 400 to everything, which told
// the browser that a crashed query was the user's fault and put the raw error
// text on their screen. Now a request that really is malformed says 400, and a
// genuine fault says 500 and keeps the detail in the server log.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);

  let status = err.status || err.statusCode || 500;
  let message = err.message || 'Something went wrong on our side.';

  // multer reports its own limits through err.code.
  if (err.code === 'LIMIT_FILE_SIZE') {
    status = 413;
    message = 'That image is larger than 3 MB. Choose a smaller one.';
  } else if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
    status = 400;
    message = 'Attach a single photo.';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'That request was too large.';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'That request was not valid JSON.';
  } else if (err.message === 'Upload a JPG, PNG or WEBP image.') {
    status = 400;
  }

  // A 5xx normally means something broke that the caller can do nothing about,
  // so the detail stays in the log. An error marked `expose` is different: it
  // is a deliberate, already-safe sentence about how the deployment is
  // configured, and replacing it with "something went wrong" would tell the
  // farmer whose upload just failed strictly less than we know.
  if (status >= 500 && !err.expose) {
    console.error(err);
    // The stack trace is for the log, not for the browser.
    message = 'Something went wrong on our side.';
  } else if (status >= 500) {
    console.error(`${status}: ${err.message}`);
  }

  res.status(status).json({ error: message });
});

// ---------------------------------------------------------------- lifecycle

// On Vercel there is no server to start: the platform imports this module and
// calls the exported app itself for each request, and a listening socket in a
// serverless function is at best ignored. Locally it is the whole point.
if (!process.env.VERCEL) {
  const server = app.listen(PORT, () => {
    console.log(`Embu Marketplace running at http://localhost:${PORT}`);
    console.log('Database: postgres');
  });

  // Stop accepting connections, let the ones in flight finish, then close the
  // pool. Without this a restart can cut a write off halfway.
  const shutdown = (signal) => {
    console.log();
    console.log(`${signal} received, shutting down.`);
    server.close(async () => {
      try { await db.pool.end(); } catch { /* already closed */ }
      process.exit(0);
    });
    // If something is holding a socket open, do not wait forever.
    setTimeout(() => process.exit(1), 8000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

// A promise nobody caught should be loud in the log rather than silent.
process.on('unhandledRejection', (reason) => console.error('Unhandled rejection:', reason));

module.exports = app;
