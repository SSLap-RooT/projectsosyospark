-- Only a public venue configuration persists. No participant coordinates.
ALTER TYPE event_verification_source ADD VALUE IF NOT EXISTS 'gps';
--> statement-breakpoint
ALTER TABLE events ADD COLUMN gps_attendance jsonb,
 ADD CONSTRAINT events_gps_config CHECK (gps_attendance IS NULL OR (
   attendance_mode='event_code' AND hosting_mode='direct_venue'
   AND gps_attendance ?& ARRAY['mode','latitude','longitude','radius']
   AND gps_attendance->>'mode' IN ('gps','gps_qr')
   AND gps_attendance->>'radius' IN ('50','100','250')
   AND (gps_attendance->>'latitude')::numeric BETWEEN 35 AND 43
   AND (gps_attendance->>'longitude')::numeric BETWEEN 25 AND 46
 ));
