// Opens the Postgres connection pool and makes sure the tables exist.
// Every other file imports `db` from here.
//
// This used to be SQLite on the local disk. Serverless changed the
// requirement: a Vercel function gets a read-only filesystem and a container
// that can vanish between two requests, so a database that lives in a file
// beside the code cannot work. Postgres is a server the functions dial out to,
// which is the shape the platform needs.

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const CONNECTION_STRING = process.env.DATABASE_URL;

if (!CONNECTION_STRING) {
  throw new Error(
    'DATABASE_URL is not set.\n' +
    'This app needs a Postgres connection string, for example:\n' +
    '  postgres://user:password@host/database?sslmode=require\n' +
    'Copy .env.example to .env and fill it in, or create a free database at neon.tech.'
  );
}

// Hosted Postgres (Neon, Supabase, Vercel) terminates TLS with a certificate
// this process has no local root for, so verification is turned off while the
// transport stays encrypted. A plain local postgres:// gets no TLS at all.
const isLocal = /@(localhost|127\.0\.0\.1)/.test(CONNECTION_STRING);

const pool = new Pool({
  connectionString: CONNECTION_STRING,
  ssl: isLocal ? false : { rejectUnauthorized: false },
  // A serverless function is one request at a time, so it has no use for a
  // wide pool, and every idle connection it holds is one the next function
  // cannot have. Postgres has a hard connection ceiling and these add up.
  max: process.env.VERCEL ? 1 : 10,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 10_000,
});

// A pooled client can be dropped by the server at any time. Without a listener
// that arrives as an unhandled 'error' event and takes the process down.
pool.on('error', (err) => console.error('Idle Postgres client error:', err.message));

// The queries in this project were written for SQLite, which numbers its
// placeholders with a bare "?". Postgres wants $1, $2, $3. Rewriting them here
// keeps the query strings readable and, more to the point, keeps the dynamic
// WHERE builder in routes/listings.js working by pushing onto an array rather
// than tracking an index by hand.
function toPg(sql) {
  let n = 0;
  return sql.replace(/\?/g, () => `$${++n}`);
}

// --- the four shapes every route needs ---------------------------------------

// Full result, for when rowCount matters.
async function query(sql, params = []) {
  return pool.query(toPg(sql), params);
}

// One row or undefined. Replaces better-sqlite3's .get().
async function one(sql, params = []) {
  const { rows } = await pool.query(toPg(sql), params);
  return rows[0];
}

// Every row. Replaces .all().
async function many(sql, params = []) {
  const { rows } = await pool.query(toPg(sql), params);
  return rows;
}

// A write. Replaces .run(). Returns how many rows it touched, and the first
// returned row when the statement ends in RETURNING.
async function run(sql, params = []) {
  const result = await pool.query(toPg(sql), params);
  return { rowCount: result.rowCount, row: result.rows[0] };
}

// Runs schema.sql. Every statement is IF NOT EXISTS, so it is safe to repeat,
// but unlike the SQLite version this is not called on import: a serverless
// cold start should not pay for a DDL round trip on every boot. `npm run
// migrate` calls it, and so does the seed.
async function migrate() {
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(schema);
}

module.exports = { pool, query, one, many, run, migrate, toPg };
