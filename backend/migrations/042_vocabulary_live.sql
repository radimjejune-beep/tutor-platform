CREATE TABLE vocabulary_live (
 id SERIAL PRIMARY KEY,
 tutor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 request_key UUID NOT NULL,
 code VARCHAR(8) NOT NULL UNIQUE,
 title VARCHAR(200) NOT NULL,
 subject VARCHAR(255) NOT NULL,
 set_id INTEGER REFERENCES word_sets(id) ON DELETE SET NULL,
 group_id INTEGER REFERENCES groups(id) ON DELETE SET NULL,
 lesson_id INTEGER REFERENCES lessons(id) ON DELETE SET NULL,
 mode VARCHAR(16) NOT NULL CHECK(mode IN ('calm','competition')),
 direction VARCHAR(16) NOT NULL CHECK(direction IN ('translation','term')),
 format VARCHAR(16) NOT NULL CHECK(format IN ('choice','write','mixed')),
 seconds INTEGER CHECK(seconds BETWEEN 10 AND 120),
 speed_bonus BOOLEAN NOT NULL DEFAULT FALSE,
 questions JSONB NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'lobby' CHECK(status IN ('lobby','question','reveal','finished','cancelled')),
 question_index INTEGER NOT NULL DEFAULT 0,
 opened_at TIMESTAMPTZ,
 finished_at TIMESTAMPTZ,
 revision INTEGER NOT NULL DEFAULT 0,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW()+INTERVAL '24 hours',
 UNIQUE(tutor_id,request_key),
 CHECK(NOT speed_bonus OR(mode='competition' AND seconds IS NOT NULL))
);
CREATE INDEX vocabulary_live_owner ON vocabulary_live(tutor_id,created_at DESC);
CREATE TABLE vocabulary_live_members (
 session_id INTEGER NOT NULL REFERENCES vocabulary_live(id) ON DELETE CASCADE,
 student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
 joined_at TIMESTAMPTZ,
 leaderboard BOOLEAN NOT NULL DEFAULT FALSE,
 PRIMARY KEY(session_id,student_id)
);
CREATE INDEX vocabulary_live_student ON vocabulary_live_members(student_id,session_id);
CREATE TABLE vocabulary_live_answers (
 session_id INTEGER NOT NULL,
 student_id INTEGER NOT NULL,
 question_index INTEGER NOT NULL,
 given TEXT NOT NULL,
 correct BOOLEAN NOT NULL,
 typo BOOLEAN NOT NULL DEFAULT FALSE,
 bonus INTEGER NOT NULL DEFAULT 0 CHECK(bonus BETWEEN 0 AND 20),
 accepted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
 submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 PRIMARY KEY(session_id,student_id,question_index),
 FOREIGN KEY(session_id,student_id) REFERENCES vocabulary_live_members(session_id,student_id) ON DELETE CASCADE
);
