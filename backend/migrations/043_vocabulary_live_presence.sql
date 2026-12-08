-- Presence is scoped to a check and is refreshed only by the pupil's own profile.
ALTER TABLE vocabulary_live_members ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;
