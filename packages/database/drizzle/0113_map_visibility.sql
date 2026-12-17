-- Existing anonymous band consent never grants exact counts or name sharing.
ALTER TABLE mobile_map_preferences
 ADD COLUMN exact_count boolean NOT NULL DEFAULT false,
 ADD COLUMN show_venue_name boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE organization_profiles ADD COLUMN map_icon text NOT NULL DEFAULT 'pin'
 CHECK (map_icon IN ('pin','cafe','food','sport','culture','games','outdoor','shop','beauty','hotel','music'));
