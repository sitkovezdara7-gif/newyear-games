const { createClient } = require('@libsql/client');
const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN,
});

async function initDb() {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, username TEXT, avatar TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS profiles (user_id INTEGER PRIMARY KEY, total_score INTEGER DEFAULT 0, achievements TEXT DEFAULT '[]', last_bonus_date TEXT, currency INTEGER DEFAULT 0, pet_level INTEGER DEFAULT 1, pet_last_login TEXT, active_skin TEXT DEFAULT '⛄', updated_at DATETIME DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS teams (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE NOT NULL, invite_code TEXT UNIQUE NOT NULL, owner_id INTEGER NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS team_members (team_id INTEGER NOT NULL, user_id INTEGER NOT NULL, role TEXT DEFAULT 'member', joined_at DATETIME DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (team_id, user_id));
    CREATE TABLE IF NOT EXISTS matches (id INTEGER PRIMARY KEY AUTOINCREMENT, game_type TEXT NOT NULL, host_id INTEGER NOT NULL, status TEXT DEFAULT 'waiting', state TEXT DEFAULT '{}', max_players INTEGER DEFAULT 2, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS match_players (match_id INTEGER NOT NULL, user_id INTEGER NOT NULL, slot INTEGER NOT NULL, score INTEGER DEFAULT 0, joined_at DATETIME DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (match_id, user_id));
  `);
}
initDb().catch(console.error);
module.exports = db;