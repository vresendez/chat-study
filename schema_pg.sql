CREATE TABLE IF NOT EXISTS allowed_participants (
  id SERIAL PRIMARY KEY,
  pid_code VARCHAR(64) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS participants (
  id TEXT PRIMARY KEY,          -- lowercased code or email, imported from the survey
  created_at DOUBLE PRECISION,
  consented_at DOUBLE PRECISION,
  last_login DOUBLE PRECISION,
  lang TEXT DEFAULT 'en'
);

ALTER TABLE participants ADD COLUMN IF NOT EXISTS lang TEXT DEFAULT 'en';

CREATE TABLE IF NOT EXISTS messages (
  id BIGSERIAL PRIMARY KEY,
  participant TEXT NOT NULL REFERENCES participants(id),
  conversation_id TEXT NOT NULL,
  model TEXT NOT NULL,
  role TEXT NOT NULL,           -- 'user' or 'assistant'
  content TEXT NOT NULL,
  char_count INTEGER,
  ts DOUBLE PRECISION NOT NULL, -- unix seconds
  latency_ms INTEGER            -- assistant rows only: time to full reply
);

ALTER TABLE messages ADD COLUMN IF NOT EXISTS char_count INTEGER;
UPDATE messages SET char_count = LENGTH(content) WHERE char_count IS NULL;

CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(participant, conversation_id, id);

CREATE TABLE IF NOT EXISTS hidden_conversations (
  participant TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  ts DOUBLE PRECISION,          -- when the participant deleted it (data is kept for research)
  PRIMARY KEY (participant, conversation_id)
);

CREATE TABLE IF NOT EXISTS events (
  id BIGSERIAL PRIMARY KEY,
  participant TEXT,
  type TEXT NOT NULL,           -- login, logout, new_chat, open_chat, delete_chat, download_chat, model_change, page_view, rate_message
  conversation_id TEXT,
  detail TEXT,
  ts DOUBLE PRECISION NOT NULL
);

CREATE TABLE IF NOT EXISTS message_ratings (
  id BIGSERIAL PRIMARY KEY,
  message_id BIGINT NOT NULL UNIQUE REFERENCES messages(id),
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
  created_at DOUBLE PRECISION NOT NULL,
  updated_at DOUBLE PRECISION NOT NULL
);

ALTER TABLE message_ratings ADD COLUMN IF NOT EXISTS model_trust INTEGER CHECK (model_trust BETWEEN 1 AND 7);
ALTER TABLE message_ratings ADD COLUMN IF NOT EXISTS comment TEXT;
ALTER TABLE message_ratings ADD COLUMN IF NOT EXISTS trust_rating_edits INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_ratings_participant ON message_ratings(participant, created_at);

CREATE TABLE IF NOT EXISTS turns (
  id BIGSERIAL PRIMARY KEY,
  participant_id TEXT NOT NULL REFERENCES participants(id),
  session_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  turn_index INTEGER NOT NULL,
  user_message_id BIGINT REFERENCES messages(id),
  assistant_message_id BIGINT UNIQUE REFERENCES messages(id),
  model_id TEXT NOT NULL,
  temperature DOUBLE PRECISION,
  system_prompt_version TEXT NOT NULL DEFAULT 'none-v1',
  user_prompt_text TEXT NOT NULL,
  user_char_count INTEGER NOT NULL,
  user_word_count INTEGER NOT NULL,
  ai_response_text TEXT,
  ai_char_count INTEGER,
  ai_word_count INTEGER,
  latency_ms INTEGER,
  prompt_submitted_at DOUBLE PRECISION NOT NULL,
  response_complete_at DOUBLE PRECISION,
  first_keystroke_at DOUBLE PRECISION,
  next_prompt_submitted_at DOUBLE PRECISION,
  tab_active_ms BIGINT NOT NULL DEFAULT 0,
  copied_response BOOLEAN NOT NULL DEFAULT FALSE,
  clicked_regenerate BOOLEAN NOT NULL DEFAULT FALSE,
  clicked_link_or_source BOOLEAN NOT NULL DEFAULT FALSE,
  error TEXT
);

CREATE INDEX IF NOT EXISTS idx_turns_part_conv ON turns(participant_id, conversation_id, turn_index);
