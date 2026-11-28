-- Occupation is optional: existing members add it from their profile.
ALTER TABLE member_profiles
  ADD COLUMN IF NOT EXISTS occupation varchar(120);
