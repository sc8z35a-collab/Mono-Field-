-- Migration 0014: Security tables (MCP sessions, MCP account tokens, one-vote guard, dedup guard), board author ownership, and CVV purge

CREATE TABLE IF NOT EXISTS mcp_sessions (
  session_id TEXT PRIMARY KEY,
  protocol_version TEXT NOT NULL,
  client_name TEXT,
  client_version TEXT,
  created_at TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mcp_sessions_exp ON mcp_sessions(expires_at);

CREATE TABLE IF NOT EXISTS mcp_api_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'MCP Client',
  created_at TEXT NOT NULL,
  last_used_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_mcp_api_tokens_user ON mcp_api_tokens(user_id);

CREATE TABLE IF NOT EXISTS content_votes (
  target_type TEXT NOT NULL,
  target_id INTEGER NOT NULL,
  voter_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (target_type, target_id, voter_key)
);

CREATE TABLE IF NOT EXISTS submission_dedup (
  scope TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  created_at_sec INTEGER NOT NULL,
  PRIMARY KEY (scope, fingerprint)
);

-- Track poster identity key to prevent self-reporting on external board
ALTER TABLE external_board_posts ADD COLUMN author_key TEXT;

-- Purge any previously saved CVV/security codes from server storage
UPDATE user_saved_checkout SET card_csc = '';
