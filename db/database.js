// Opens the SQLite file and makes sure the tables exist.
// Every other file imports `db` from here.

const fs = require('fs');
const path = require('path');

const DB_FILE = path.join(__dirname, 'marketplace.db');

// Two ways to reach SQLite, tried in order:
//
//   1. better-sqlite3 is a compiled C addon. Fast, but it only installs cleanly
//      when npm can find a prebuilt binary for the running Node version.
//   2. node:sqlite is built into Node 22.5 and newer. Nothing to compile.
//
// Both expose .prepare() and .exec() with the same shape, which is all the rest
// of this project uses, so the routes do not care which one answered.
function open() {
  try {
    const Database = require('better-sqlite3');
    const db = new Database(DB_FILE);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    return { db, driver: 'better-sqlite3' };
  } catch (nativeError) {
    let DatabaseSync;
    try {
      ({ DatabaseSync } = require('node:sqlite'));
    } catch {
      throw new Error(
        'No SQLite driver available.\n' +
        'Either run this on Node 22.5 or newer, which has SQLite built in,\n' +
        'or install better-sqlite3 successfully (it needs C++ build tools).\n' +
        `The better-sqlite3 load failed with: ${nativeError.message}`
      );
    }
    const db = new DatabaseSync(DB_FILE);
    db.exec('PRAGMA journal_mode = WAL');
    db.exec('PRAGMA foreign_keys = ON');
    return { db, driver: 'node:sqlite' };
  }
}

const { db, driver } = open();

// Run schema.sql on every boot. All statements use IF NOT EXISTS,
// so this is safe to repeat.
const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
db.exec(schema);

module.exports = db;
module.exports.driver = driver;
