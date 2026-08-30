// Signup, login, logout, and "who am I".

const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/database');
const { signupPayload, clean } = require('../lib/validate');
const { rateLimit, refund } = require('../middleware/rateLimit');

const router = express.Router();

// Never send password_hash to the browser. Every response that carries a user
// goes through this, so there is one place to check rather than six.
function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    location: user.location,
  };
}

// Logging a user in replaces the session id rather than reusing the one the
// browser already had. If someone managed to plant a known session id before
// login, that id is worthless the moment the login succeeds.
function startSession(req, user) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.user = publicUser(user);
      req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

// Guessing a password is the one request worth spending real effort on, and
// bcrypt makes every guess cost the server CPU. Signup is capped too, so the
// users table cannot be filled from one address.
//
// Both limits are spent only on attempts that were well formed. A mistyped
// phone number is a person filling in a form, not an attack, and locking
// someone out of signing up because they got their own number wrong four times
// would be the limiter doing more damage than the thing it guards against.
const loginLimit = rateLimit({
  max: 10,
  windowMs: 10 * 60 * 1000,
  message: 'Too many login attempts. Wait ten minutes and try again.',
});

const signupLimit = rateLimit({
  max: 10,
  windowMs: 60 * 60 * 1000,
  message: 'Too many accounts created from here. Try again later.',
});

// POST /api/auth/signup
router.post('/signup', signupLimit, async (req, res, next) => {
  const { error, value } = signupPayload(req.body);
  if (error) {
    refund(req);
    return res.status(400).json({ error });
  }

  const { name, email, phone, location, role, password } = value;

  const existing = await db.one('SELECT id FROM users WHERE email = ?', [email]);
  if (existing) {
    return res.status(409).json({ error: 'That email already has an account. Log in instead.' });
  }

  const password_hash = bcrypt.hashSync(password, 10);

  let user;
  try {
    // RETURNING replaces SQLite's lastInsertRowid: Postgres hands the whole
    // new row back from the INSERT, so there is no second SELECT to run.
    const inserted = await db.run(`
      INSERT INTO users (name, email, phone, password_hash, role, location)
      VALUES (?, ?, ?, ?, ?, ?)
      RETURNING *
    `, [name, email, phone, password_hash, role, location]);
    user = inserted.row;
  } catch (err) {
    // Two requests can both pass the SELECT above before either INSERTs. The
    // UNIQUE index on email is what actually decides it, so the loser is told
    // the same thing the SELECT would have told them. 23505 is Postgres for
    // unique_violation.
    if (err.code === '23505') {
      return res.status(409).json({ error: 'That email already has an account. Log in instead.' });
    }
    return next(err);
  }

  try {
    await startSession(req, user);
  } catch (err) {
    return next(err);
  }

  res.status(201).json({ user: req.session.user });
});

// POST /api/auth/login
router.post('/login', loginLimit, async (req, res, next) => {
  const email = clean(req.body.email).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    refund(req);
    return res.status(400).json({ error: 'Enter your email and password.' });
  }

  const user = await db.one('SELECT * FROM users WHERE email = ?', [email]);

  // One message for both "no such email" and "wrong password". Telling them
  // apart would let anyone check which addresses have accounts here.
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'That email and password do not match.' });
  }

  try {
    await startSession(req, user);
  } catch (err) {
    return next(err);
  }

  refund(req);
  res.json({ user: req.session.user });
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    // The cookie is cleared as well, so the browser stops sending an id that
    // no longer resolves to anything on the server.
    res.clearCookie('embu.sid');
    res.json({ ok: true });
  });
});

// GET /api/auth/me: the frontend calls this on every page load.
router.get('/me', (req, res) => {
  res.json({ user: req.session.user || null });
});

module.exports = router;
