const path = require('path');
const Database = require('better-sqlite3');

const db = new Database(path.join(__dirname, '..', 'data', 'inclusive.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  preferences   TEXT NOT NULL DEFAULT '{}',
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS resources (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  category    TEXT NOT NULL CHECK (category IN ('education','employment','services','information')),
  title       TEXT NOT NULL,
  description TEXT NOT NULL,
  provider    TEXT NOT NULL,
  url         TEXT NOT NULL,
  tags        TEXT NOT NULL DEFAULT 'all',      -- comma list: visual,hearing,mobility,cognitive,speech,all
  location    TEXT NOT NULL DEFAULT 'India',
  cost        TEXT NOT NULL DEFAULT 'Free'
);
CREATE INDEX IF NOT EXISTS idx_resources_category ON resources(category);

CREATE TABLE IF NOT EXISTS saved_resources (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resource_id INTEGER NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  saved_at    TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, resource_id)
);

CREATE TABLE IF NOT EXISTS feedback (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  message    TEXT NOT NULL,
  contact    TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

// Seed the directory on first run
const count = db.prepare('SELECT COUNT(*) AS n FROM resources').get().n;
if (count === 0) {
  const seed = require('./seedData');
  const insert = db.prepare(
    `INSERT INTO resources (category,title,description,provider,url,tags,location,cost)
     VALUES (@category,@title,@description,@provider,@url,@tags,@location,@cost)`
  );
  db.transaction((rows) => rows.forEach((r) => insert.run({ location: 'India', cost: 'Free', ...r })))(seed);
  console.log(`Seeded ${seed.length} resources.`);
}

module.exports = db;
