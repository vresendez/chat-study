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
  char_count INTEGER,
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
  model_trust INTEGER CHECK (model_trust BETWEEN 1 AND 7),
  trust_score INTEGER CHECK (trust_score BETWEEN 1 AND 7),
  source_trust INTEGER CHECK (source_trust BETWEEN 1 AND 7),
  source_na BOOLEAN NOT NULL DEFAULT FALSE,
  comment TEXT,
  prompted_by TEXT NOT NULL DEFAULT 'inline', -- 'first_modal' or 'inline'
  trust_rating_edits INTEGER NOT NULL DEFAULT 0,
  created_at REAL NOT NULL,
  updated_at REAL NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ratings_participant ON message_ratings(participant, created_at);

CREATE TABLE IF NOT EXISTS turns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  participant_id TEXT NOT NULL REFERENCES participants(id),
  session_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  turn_index INTEGER NOT NULL,
  user_message_id INTEGER REFERENCES messages(id),
  assistant_message_id INTEGER UNIQUE REFERENCES messages(id),
  model_id TEXT NOT NULL,
  temperature REAL,
  system_prompt_version TEXT NOT NULL DEFAULT 'none-v1',
  user_prompt_text TEXT NOT NULL,
  user_char_count INTEGER NOT NULL,
  user_word_count INTEGER NOT NULL,
  ai_response_text TEXT,
  ai_char_count INTEGER,
  ai_word_count INTEGER,
  latency_ms INTEGER,
  prompt_submitted_at REAL NOT NULL,
  response_complete_at REAL,
  first_keystroke_at REAL,
  next_prompt_submitted_at REAL,
  tab_active_ms INTEGER NOT NULL DEFAULT 0,
  copied_response BOOLEAN NOT NULL DEFAULT FALSE,
  clicked_regenerate BOOLEAN NOT NULL DEFAULT FALSE,
  clicked_link_or_source BOOLEAN NOT NULL DEFAULT FALSE,
  error TEXT
);

CREATE INDEX IF NOT EXISTS idx_turns_part_conv ON turns(participant_id, conversation_id, turn_index);
