ALTER TABLE "posts" ADD COLUMN "event_id" uuid REFERENCES "events"("id") ON DELETE restrict;
ALTER TABLE "posts" ADD COLUMN "show_in_feed" boolean NOT NULL DEFAULT true;
CREATE INDEX "posts_event_feed_idx" ON "posts" ("event_id", "status", "published_at", "public_id");
CREATE INDEX "posts_author_event_idx" ON "posts" ("author_user_id", "event_id", "created_at");

CREATE TABLE "event_post_quotas" (
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "event_id" uuid NOT NULL REFERENCES "events"("id") ON DELETE restrict,
  "consumed_post_count" integer NOT NULL DEFAULT 0,
  "consumed_feed_count" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "event_post_quotas_pk" PRIMARY KEY ("user_id", "event_id"),
  CONSTRAINT "event_post_quotas_post_count_chk" CHECK ("consumed_post_count" >= 0 AND "consumed_post_count" <= 3),
  CONSTRAINT "event_post_quotas_feed_count_chk" CHECK ("consumed_feed_count" >= 0 AND "consumed_feed_count" <= 2),
  CONSTRAINT "event_post_quotas_feed_lte_post_chk" CHECK ("consumed_feed_count" <= "consumed_post_count")
);
CREATE INDEX "event_post_quotas_event_idx" ON "event_post_quotas" ("event_id");
