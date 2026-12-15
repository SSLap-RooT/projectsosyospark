CREATE TABLE android_release_policy (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  minimum_version_code integer NOT NULL CHECK (minimum_version_code BETWEEN 1 AND 2100000000),
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0)
);
--> statement-breakpoint
INSERT INTO android_release_policy (minimum_version_code) VALUES (1);
