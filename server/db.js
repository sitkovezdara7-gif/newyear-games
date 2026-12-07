const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');
const config = require('./config');

fs.mkdirSync(path.dirname(config.DB_PATH), { recursive: true });
const db = new Database(config.DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    username TEXT,
    avatar TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS profiles (
    user_id INTEGER PRIMARY KEY,
    total_score INTEGER DEFAULT 0,
    achievements TEXT DEFAULT '[]',
    last_bonus_date TEXT,
    currency INTEGER DEFAULT 0,
    pet_level INTEGER DEFAULT 1,
    pet_last_login TEXT,
    active_skin TEXT DEFAULT '⛄',
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS teams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    invite_code TEXT UNIQUE NOT NULL,
    owner_id INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS team_members (
    team_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    role TEXT DEFAULT 'member',
    joined_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (team_id, user_id),
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS matches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_type TEXT NOT NULL,
    host_id INTEGER NOT NULL,
    status TEXT DEFAULT 'waiting',
    state TEXT DEFAULT '{}',
    max_players INTEGER DEFAULT 2,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS match_players (
    match_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    slot INTEGER NOT NULL,
    score INTEGER DEFAULT 0,
    joined_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (match_id, user_id),
    FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

// Миграции для старых баз данных
const userCols = db.prepare("PRAGMA table_info(users)").all();
if (!userCols.find(c => c.name === 'username')) {
  db.exec('ALTER TABLE users ADD COLUMN username TEXT');
}

const profCols = db.prepare("PRAGMA table_info(profiles)").all();
if (!profCols.find(c => c.name === 'currency')) {
  db.exec('ALTER TABLE profiles ADD COLUMN currency INTEGER DEFAULT 0');
}
if (!profCols.find(c => c.name === 'pet_level')) {
  db.exec('ALTER TABLE profiles ADD COLUMN pet_level INTEGER DEFAULT 1');
}
if (!profCols.find(c => c.name === 'pet_last_login')) {
  db.exec('ALTER TABLE profiles ADD COLUMN pet_last_login TEXT');
}
if (!profCols.find(c => c.name === 'active_skin')) {
  db.exec("ALTER TABLE profiles ADD COLUMN active_skin TEXT DEFAULT '⛄'");
}

module.exports = db;