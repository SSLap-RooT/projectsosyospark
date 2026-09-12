ALTER TABLE events
  ADD COLUMN summary varchar(280),
  ADD COLUMN agenda_text varchar(4000),
  ADD COLUMN participant_notes varchar(2000),
  ADD COLUMN contact_name varchar(120),
  ADD COLUMN contact_phone varchar(40),
  ADD COLUMN contact_email varchar(320),
  ADD COLUMN contact_url varchar(500);

ALTER TABLE organization_profiles
  ADD COLUMN logo_key varchar(512),
  ADD COLUMN cover_key varchar(512);
