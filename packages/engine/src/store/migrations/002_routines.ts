export const MIGRATION_002_ROUTINES = `
CREATE TABLE IF NOT EXISTS routines (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  plan_json TEXT NOT NULL,
  plan_schema_version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft',
  workflow_id TEXT,
  workflow_hash TEXT,
  edited_in_n8n INTEGER NOT NULL DEFAULT 0,
  builder_profile_id TEXT,
  missed_run_policy TEXT NOT NULL DEFAULT 'ask',
  last_scheduled_at TEXT,
  last_run_at TEXT,
  next_run_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS routine_runs (
  id TEXT PRIMARY KEY,
  routine_id TEXT NOT NULL,
  trigger_kind TEXT NOT NULL,
  scheduled_for TEXT,
  range_start TEXT,
  range_end TEXT,
  status TEXT NOT NULL,
  items_count INTEGER NOT NULL DEFAULT 0,
  job_ids_json TEXT NOT NULL DEFAULT '[]',
  outputs_json TEXT NOT NULL DEFAULT '[]',
  gaps_json TEXT NOT NULL DEFAULT '[]',
  error TEXT,
  started_at TEXT NOT NULL,
  finished_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_routine_runs_routine ON routine_runs(routine_id, started_at DESC);

CREATE TABLE IF NOT EXISTS routine_messages (
  id TEXT PRIMARY KEY,
  routine_id TEXT NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  response_type TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_routine_messages_routine ON routine_messages(routine_id, created_at ASC);

CREATE TABLE IF NOT EXISTS routine_processed_items (
  routine_id TEXT NOT NULL,
  item_key TEXT NOT NULL,
  processed_at TEXT NOT NULL,
  PRIMARY KEY (routine_id, item_key)
);

CREATE TABLE IF NOT EXISTS connections (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  label TEXT NOT NULL,
  config_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'untested',
  last_tested_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS verified_recipients (
  id TEXT PRIMARY KEY,
  connection_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  address TEXT NOT NULL,
  display_name TEXT NOT NULL,
  verified_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_verified_recipients_unique ON verified_recipients(connection_id, kind, address);

CREATE TABLE IF NOT EXISTS allowed_folders (
  id TEXT PRIMARY KEY,
  path TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS telegram_messages (
  connection_id TEXT NOT NULL,
  chat_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  sender TEXT NOT NULL,
  text TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  stored_at TEXT NOT NULL,
  PRIMARY KEY (connection_id, chat_id, message_id)
);

CREATE INDEX IF NOT EXISTS idx_telegram_messages_lookup ON telegram_messages(connection_id, chat_id, sent_at);
`;
