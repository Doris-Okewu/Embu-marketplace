// Creates the tables and indexes if they are not there yet.
// Run with: npm run migrate
//
// Separate from the seed because a real deployment wants the schema without
// having its data replaced by twelve sample listings.

const db = require('./database');

db.migrate()
  .then(() => {
    console.log('Schema applied.');
    return db.pool.end();
  })
  .catch(async (err) => {
    console.error('Migration failed:', err.message);
    await db.pool.end();
    process.exit(1);
  });
