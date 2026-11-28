-- Images stored on this server instead of Cloudinary. Files live under
-- MEDIA_ROOT at storage_key and are served publicly at MEDIA_PUBLIC_URL.
CREATE TABLE IF NOT EXISTS media_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  church_id uuid NOT NULL REFERENCES churches(id),
  -- Null only for images copied from Cloudinary by the import command.
  uploaded_by uuid REFERENCES users(id),
  purpose varchar(40) NOT NULL,
  storage_key varchar(255) NOT NULL,
  content_type varchar(100) NOT NULL,
  byte_size integer NOT NULL,
  width integer NOT NULL,
  height integer NOT NULL,
  -- The Cloudinary URL an imported image came from; makes the import repeatable.
  source_url text,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT media_files_purpose_valid CHECK (
    purpose IN ('PROFILE_PHOTO', 'FEED_FLYER', 'PUBLICITY_FLYER', 'PREACHER_IMAGE')
  ),
  CONSTRAINT media_files_size_positive CHECK (byte_size > 0 AND width > 0 AND height > 0),
  CONSTRAINT media_files_key_safe CHECK (storage_key ~ '^[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.webp$')
);

CREATE UNIQUE INDEX IF NOT EXISTS media_files_storage_key_unique
  ON media_files (storage_key);
CREATE UNIQUE INDEX IF NOT EXISTS media_files_source_url_unique
  ON media_files (source_url) WHERE source_url IS NOT NULL;
CREATE INDEX IF NOT EXISTS media_files_uploader_created_idx
  ON media_files (uploaded_by, created_at);
