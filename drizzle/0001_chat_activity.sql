ALTER TABLE workspace_messages
  ADD COLUMN IF NOT EXISTS activity jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS reply_to uuid,
  ADD COLUMN IF NOT EXISTS run_status text,
  ADD COLUMN IF NOT EXISTS run_expires_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS messages_reply_to_idx ON workspace_messages (reply_to);
