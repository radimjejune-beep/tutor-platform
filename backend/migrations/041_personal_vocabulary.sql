-- Learner-authored cards share spaced repetition with assigned vocabulary.
-- Existing cards and repetition history stay intact; legacy authors are not guessed.
ALTER TABLE vocab_items ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE vocab_items ADD COLUMN IF NOT EXISTS context_note TEXT;
ALTER TABLE vocab_items ADD COLUMN IF NOT EXISTS source_url TEXT;
CREATE INDEX IF NOT EXISTS idx_vocab_author ON vocab_items(created_by) WHERE created_by IS NOT NULL;
