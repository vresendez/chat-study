CREATE TABLE IF NOT EXISTS allowed_participants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pid_code VARCHAR(64) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS participants (
  id TEXT PRIMARY KEY,          -- lowercased code or email, imported from the survey
  created_at REAL,
  consented_at REAL,
  last_login REAL,
  lang TEXT DEFAULT 'en'
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  participant TEXT NOT NULL REFERENCES participants(id),
  conversation_id TEXT NOT NULL,
  model TEXT NOT NULL,
  role TEXT NOT NULL,           -- 'user' or 'assistant'
  content TEXT NOT NULL,
  ts REAL NOT NULL,             -- unix seconds
  latency_ms INTEGER            -- assistant rows only: time to full reply
);

CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(participant, conversation_id, id);

CREATE TABLE IF NOT EXISTS hidden_conversations (
  participant TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  ts REAL,                      -- when the participant deleted it (data is kept for research)
  PRIMARY KEY (participant, conversation_id)
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  participant TEXT,
  type TEXT NOT NULL,           -- login, logout, new_chat, open_chat, delete_chat, download_chat, model_change, page_view, rate_message
  conversation_id TEXT,
  detail TEXT,
  ts REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS message_ratings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id INTEGER NOT NULL UNIQUE REFERENCES messages(id),
  participant TEXT NOT NULL REFERENCES participants(id),
  conversation_id TEXT NOT NULL,
  model TEXT NOT NULL,
  trust_score INTEGER CHECK (trust_score BETWEEN 1 AND 7),
  source_trust INTEGER CHECK (source_trust BETWEEN 1 AND 7),
  source_na BOOLEAN NOT NULL DEFAULT FALSE,
  prompted_by TEXT NOT NULL DEFAULT 'inline', -- 'first_modal' or 'inline'
  created_at REAL NOT NULL,
  updated_at REAL NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ratings_participant ON message_ratings(participant, created_at);
