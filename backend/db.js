const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, 'dms.db');
const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS documents (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    description TEXT DEFAULT '',
    team       TEXT DEFAULT '',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS versions (
    id             TEXT PRIMARY KEY,
    document_id    TEXT NOT NULL,
    version_number INTEGER NOT NULL,
    file_name      TEXT NOT NULL,
    file_path      TEXT NOT NULL,
    file_size      INTEGER DEFAULT 0,
    mime_type      TEXT DEFAULT 'application/octet-stream',
    uploaded_by    TEXT DEFAULT 'Anonymous',
    notes          TEXT DEFAULT '',
    uploaded_at    INTEGER NOT NULL,
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS comments (
    id         TEXT PRIMARY KEY,
    version_id TEXT NOT NULL,
    author     TEXT NOT NULL,
    content    TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (version_id) REFERENCES versions(id) ON DELETE CASCADE
  );
`);

module.exports = db;
