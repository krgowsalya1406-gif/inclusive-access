const { Pool } = require('pg');

// Production: set DATABASE_URL (e.g. Render Postgres). Without it the app falls back to an
// in-memory database so it still starts, but nothing is kept after a restart.
let pool;
let persistent = false;
if (process.env.DATABASE_URL) {
  const url = process.env.DATABASE_URL;
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  pool = new Pool({
    connectionString: url,
    ssl: local || process.env.PGSSL === 'disable' ? false : { rejectUnauthorized: false },
    max: 5
  });
  persistent = true;
} else {
  const { newDb } = require('pg-mem');
  pool = new (newDb().adapters.createPg().Pool)();
  console.warn('DATABASE_URL is not set: using a temporary in-memory database. Accounts will be lost on restart.');
}

const query = async (text, params = []) => (await pool.query(text, params)).rows;
const one = async (text, params = []) => (await query(text, params))[0];

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  preferences   TEXT NOT NULL DEFAULT '{}',
  created_at    TIMESTAMP NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS resources (
  id          SERIAL PRIMARY KEY,
  category    TEXT NOT NULL CHECK (category IN ('education','employment','services','information')),
  title       TEXT NOT NULL,
  description TEXT NOT NULL,
  provider    TEXT NOT NULL,
  url         TEXT NOT NULL,
  tags        TEXT NOT NULL DEFAULT 'all',
  location    TEXT NOT NULL DEFAULT 'India',
  state       TEXT NOT NULL DEFAULT 'All India',
  cost        TEXT NOT NULL DEFAULT 'Free'
);
CREATE INDEX IF NOT EXISTS idx_resources_category ON resources(category);
CREATE TABLE IF NOT EXISTS saved_resources (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resource_id INTEGER NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  saved_at    TIMESTAMP NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, resource_id)
);
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS em_contacts (
  id           SERIAL PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  phone        TEXT NOT NULL,
  relationship TEXT NOT NULL DEFAULT '',
  is_primary   BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS em_messages (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text_en    TEXT NOT NULL,
  text_ta    TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS em_activity (
  id            SERIAL PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message       TEXT NOT NULL,
  language      TEXT NOT NULL DEFAULT 'en',
  contact_id    INTEGER,
  contact_name  TEXT NOT NULL DEFAULT '',
  method        TEXT NOT NULL,
  with_location BOOLEAN NOT NULL DEFAULT FALSE,
  status        TEXT NOT NULL DEFAULT 'opened',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS comm_cards (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label      TEXT NOT NULL,
  text_en    TEXT NOT NULL DEFAULT '',
  text_ta    TEXT NOT NULL DEFAULT '',
  icon       TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS activity (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  title      TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS barrier_reports (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  lat         DOUBLE PRECISION NOT NULL,
  lng         DOUBLE PRECISION NOT NULL,
  category    TEXT NOT NULL,
  place_name  TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'new',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS feedback (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  message    TEXT NOT NULL,
  contact    TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT now()
);
ALTER TABLE resources ADD COLUMN IF NOT EXISTS verified_on DATE;
ALTER TABLE barrier_reports ADD COLUMN IF NOT EXISTS place_ref TEXT NOT NULL DEFAULT '';
ALTER TABLE barrier_reports ADD COLUMN IF NOT EXISTS photo TEXT;
ALTER TABLE barrier_reports ADD COLUMN IF NOT EXISTS photo_mime TEXT;
CREATE TABLE IF NOT EXISTS schemes (
  id          SERIAL PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,
  title       TEXT NOT NULL,
  level       TEXT NOT NULL,
  state       TEXT NOT NULL DEFAULT 'All India',
  category    TEXT NOT NULL,
  summary     TEXT NOT NULL,
  eligibility TEXT NOT NULL DEFAULT '[]',
  how_to_apply TEXT NOT NULL DEFAULT '[]',
  documents   TEXT NOT NULL DEFAULT '[]',
  source_name TEXT NOT NULL,
  source_url  TEXT NOT NULL,
  apply_url   TEXT NOT NULL DEFAULT '',
  notes       TEXT NOT NULL DEFAULT '',
  verified_on DATE
);
ALTER TABLE comm_cards ADD COLUMN IF NOT EXISTS text_hi TEXT NOT NULL DEFAULT '';
ALTER TABLE comm_cards ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'needs';
ALTER TABLE comm_cards ADD COLUMN IF NOT EXISTS favourite BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE comm_cards ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;
ALTER TABLE comm_cards ADD COLUMN IF NOT EXISTS picture TEXT NOT NULL DEFAULT '';
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'suggestion';
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS rating INTEGER;
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'new';
ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'general';
CREATE TABLE IF NOT EXISTS notifications (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL DEFAULT '',
  link       TEXT,
  is_read    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS learning_items (
  id          SERIAL PRIMARY KEY,
  slug        TEXT UNIQUE,
  title       TEXT NOT NULL,
  description TEXT NOT NULL,
  simple_text TEXT NOT NULL DEFAULT '',
  category    TEXT NOT NULL,
  url         TEXT,
  source_name TEXT NOT NULL DEFAULT '',
  file_name   TEXT,
  file_mime   TEXT,
  file_data   TEXT,
  owner_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  verified_on DATE,
  created_at  TIMESTAMP NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS learning_progress (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id    INTEGER NOT NULL REFERENCES learning_items(id) ON DELETE CASCADE,
  bookmarked BOOLEAN NOT NULL DEFAULT FALSE,
  status     TEXT NOT NULL DEFAULT 'todo',
  updated_at TIMESTAMP NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, item_id)
);
CREATE TABLE IF NOT EXISTS jobs (
  id                 SERIAL PRIMARY KEY,
  title              TEXT NOT NULL,
  employer           TEXT NOT NULL,
  location           TEXT NOT NULL DEFAULT '',
  remote             BOOLEAN NOT NULL DEFAULT FALSE,
  category           TEXT NOT NULL DEFAULT 'other',
  description        TEXT NOT NULL DEFAULT '',
  accessibility_info TEXT NOT NULL DEFAULT '',
  apply_url          TEXT NOT NULL,
  source_name        TEXT NOT NULL,
  verified_on        DATE,
  active             BOOLEAN NOT NULL DEFAULT TRUE,
  created_at         TIMESTAMP NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS job_tracker (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id     INTEGER REFERENCES jobs(id) ON DELETE SET NULL,
  title      TEXT NOT NULL,
  employer   TEXT NOT NULL DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'saved',
  notes      TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMP NOT NULL DEFAULT now(),
  created_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS employment_profiles (
  user_id     INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  headline    TEXT NOT NULL DEFAULT '',
  skills      TEXT NOT NULL DEFAULT '',
  categories  TEXT NOT NULL DEFAULT '',
  work_needs  TEXT NOT NULL DEFAULT '',
  resume_name TEXT,
  resume_mime TEXT,
  resume_data TEXT,
  updated_at  TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, is_read, id DESC);
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS screenshot TEXT;
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS reference TEXT;
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT now();
CREATE UNIQUE INDEX IF NOT EXISTS feedback_reference_uq ON feedback (reference);
CREATE TABLE IF NOT EXISTS feedback_notes (
  id          SERIAL PRIMARY KEY,
  feedback_id INTEGER NOT NULL REFERENCES feedback(id) ON DELETE CASCADE,
  body        TEXT NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS feedback_notes_fb ON feedback_notes (feedback_id);
CREATE TABLE IF NOT EXISTS planner_items (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id    TEXT NOT NULL,
  kind       TEXT NOT NULL,
  data       TEXT NOT NULL DEFAULT '{}',
  updated_at BIGINT NOT NULL DEFAULT 0,
  deleted    BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (user_id, item_id)
);
CREATE TABLE IF NOT EXISTS checker_scans (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target     TEXT NOT NULL,
  source     TEXT NOT NULL,
  score      INTEGER NOT NULL,
  grade      TEXT NOT NULL DEFAULT '',
  counts     TEXT NOT NULL DEFAULT '{}',
  result     TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS checker_scans_user ON checker_scans (user_id, id);
ALTER TABLE checker_scans ADD COLUMN IF NOT EXISTS formula INTEGER NOT NULL DEFAULT 1;
`;

// Scans saved with the first scoring formula are re-scored once from their own stored issues and passed checks.
async function rescoreScans(pool) {
  const { scoreOf } = require('./lib/auditScore');
  const rows = (await pool.query('SELECT id, result FROM checker_scans WHERE formula < 2')).rows || [];
  for (const r of rows) {
    try {
      const rep = JSON.parse(r.result); const sc = scoreOf(rep.issues || [], (rep.passed || []).length);
      if (sc.score === null) { await pool.query('DELETE FROM checker_scans WHERE id = $1', [r.id]); continue; }
      rep.score = sc.score; rep.grade = sc.grade; rep.counts = sc.counts; rep.breakdown = sc.breakdown;
      await pool.query('UPDATE checker_scans SET score=$1, grade=$2, counts=$3, result=$4, formula=2 WHERE id=$5', [sc.score, sc.grade, JSON.stringify(sc.counts), JSON.stringify(rep), r.id]);
    } catch { await pool.query('UPDATE checker_scans SET formula=2 WHERE id=$1', [r.id]); }
  }
}

async function init() {
  await pool.query(SCHEMA);
  await rescoreScans(pool);
  // Older databases may not have the state column yet
  await pool.query("ALTER TABLE resources ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT 'All India'");

  // Sessions issued before a password change stop working (see middleware/auth.js)
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ');

  // Keep the directory in step with seedData.js: add new entries, refresh the text and link of existing ones.
  // Matching is by title, so entries added later by hand with other titles are left alone.
  const seed = require('./seedData');
  let added = 0;
  for (const r of seed) {
    const vals = [r.category, r.title, r.description, r.provider, r.url, r.tags, r.location || 'India', r.state || 'All India', r.cost || 'Free'];
    const found = await one('SELECT id FROM resources WHERE title = $1', [r.title]);
    if (found) {
      await pool.query(
        'UPDATE resources SET category=$1, description=$2, provider=$3, url=$4, tags=$5, location=$6, state=$7, cost=$8 WHERE id=$9',
        [vals[0], ...vals.slice(2), found.id]
      );
    } else {
      await pool.query(
        `INSERT INTO resources (category,title,description,provider,url,tags,location,state,cost)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, vals);
      added++;
    }
  }
  if (added) console.log(`Added ${added} directory entries.`);

  // Government schemes: add new ones, refresh the text of existing ones, and never move a verified date backwards
  for (const s of require('./seedSchemes')) {
    const v = [s.slug, s.title, s.level, s.state, s.category, s.summary, JSON.stringify(s.eligibility), JSON.stringify(s.how_to_apply), JSON.stringify(s.documents), s.source_name, s.source_url, s.apply_url, s.notes];
    const f = await one('SELECT id, verified_on FROM schemes WHERE slug = $1', [s.slug]);
    if (!f) await pool.query('INSERT INTO schemes (slug,title,level,state,category,summary,eligibility,how_to_apply,documents,source_name,source_url,apply_url,notes,verified_on) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)', [...v, s.verified_on]);
    else {
      const keep = f.verified_on && String(f.verified_on.toISOString ? f.verified_on.toISOString() : f.verified_on).slice(0, 10) > s.verified_on;
      await pool.query('UPDATE schemes SET title=$2, level=$3, state=$4, category=$5, summary=$6, eligibility=$7, how_to_apply=$8, documents=$9, source_name=$10, source_url=$11, apply_url=$12, notes=$13' + (keep ? '' : ', verified_on=$14') + ' WHERE slug=$1', keep ? v : [...v, s.verified_on]);
    }
  }
  // Education hub starting entries: insert if missing, otherwise refresh the text (admin-added items are never touched)
  const hubs = require('./seedHubs');
  for (const s of hubs.learning) {
    const f = await one('SELECT id FROM learning_items WHERE slug = $1', [s.slug]);
    if (!f) await pool.query('INSERT INTO learning_items (slug,title,description,simple_text,category,url,source_name,verified_on) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [s.slug, s.title, s.description, s.simple_text, s.category, s.url, s.source_name, hubs.VERIFIED]);
    else await pool.query('UPDATE learning_items SET title=$2, description=$3, simple_text=$4, category=$5, url=$6, source_name=$7 WHERE slug=$1', [s.slug, s.title, s.description, s.simple_text, s.category, s.url, s.source_name]);
  }
  console.log(persistent ? 'Connected to Postgres.' : 'Using in-memory database.');
}

// Admin = an email listed in ADMIN_EMAILS (comma separated). Checked on every request, so no database flag can be forged.
const isAdminEmail = (email) => (process.env.ADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean).includes(String(email || '').toLowerCase());

module.exports = { query, one, pool, isAdminEmail, ready: init() };
