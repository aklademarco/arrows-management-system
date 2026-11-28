-- Birthday celebrations: one church-wide announcement per local day, and
-- personal wishes from pastors and department leaders to the celebrant.

-- Records that a church's birthday announcement for a local date has been
-- queued, so the scheduler never announces the same day twice.
CREATE TABLE IF NOT EXISTS birthday_announcement_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  church_id uuid NOT NULL REFERENCES churches(id),
  celebration_date date NOT NULL,
  celebrant_count integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT birthday_announcement_runs_count_not_negative
    CHECK (celebrant_count >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS birthday_announcement_runs_church_date_unique
  ON birthday_announcement_runs (church_id, celebration_date);

-- A wish is kept permanently as part of the member's record. One wish per
-- sender per celebrant per birthday prevents accidental or abusive repeats.
CREATE TABLE IF NOT EXISTS birthday_wishes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  church_id uuid NOT NULL REFERENCES churches(id),
  celebrant_member_id uuid NOT NULL REFERENCES member_profiles(id),
  sender_user_id uuid NOT NULL REFERENCES users(id),
  celebration_date date NOT NULL,
  message varchar(500) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT birthday_wishes_message_not_blank
    CHECK (char_length(btrim(message)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS birthday_wishes_once_per_birthday
  ON birthday_wishes (sender_user_id, celebrant_member_id, celebration_date);

CREATE INDEX IF NOT EXISTS birthday_wishes_celebrant_date_idx
  ON birthday_wishes (celebrant_member_id, celebration_date);
