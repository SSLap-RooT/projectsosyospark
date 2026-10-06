ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'organization_announcement';
--> statement-breakpoint
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'organization_campaign';
--> statement-breakpoint
ALTER TYPE notification_entity_type ADD VALUE IF NOT EXISTS 'organization_announcement';
--> statement-breakpoint
ALTER TYPE notification_entity_type ADD VALUE IF NOT EXISTS 'promo_campaign';
--> statement-breakpoint
ALTER TABLE notification_preferences ADD COLUMN organization_updates boolean NOT NULL DEFAULT true;
--> statement-breakpoint
ALTER TABLE organization_announcements ADD COLUMN followers_notified_at timestamptz;
--> statement-breakpoint
ALTER TABLE promo_campaigns ADD COLUMN followers_notified_at timestamptz;
--> statement-breakpoint
UPDATE organization_announcements SET followers_notified_at = now() WHERE published_at IS NOT NULL;
--> statement-breakpoint
UPDATE promo_campaigns SET followers_notified_at = now() WHERE status IN ('active', 'paused', 'expired', 'cancelled');
--> statement-breakpoint
CREATE INDEX promo_campaigns_unnotified_idx ON promo_campaigns (starts_at) WHERE followers_notified_at IS NULL;
