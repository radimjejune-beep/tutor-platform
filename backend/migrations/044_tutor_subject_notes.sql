-- Private teaching context. Not part of the student / family record.
CREATE TABLE tutor_subject_notes (
  tutor_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id integer NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject text NOT NULL,
  goal text NOT NULL DEFAULT '',
  interests text NOT NULL DEFAULT '',
  difficulties text NOT NULL DEFAULT '',
  revision integer NOT NULL DEFAULT 1,
  PRIMARY KEY (tutor_id, student_id, subject)
);
