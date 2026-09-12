CREATE TYPE "platform_role" AS ENUM ('super_admin', 'province_admin', 'district_admin');
CREATE TYPE "group_scope" AS ENUM ('province', 'district');
CREATE TYPE "group_status" AS ENUM (
  'draft',
  'pending_approval',
  'active',
  'rejected',
  'changes_requested',
  'suspended',
  'archived'
);
CREATE TYPE "group_membership_role" AS ENUM ('owner', 'admin', 'moderator', 'member');
CREATE TYPE "group_membership_status" AS ENUM ('active', 'removed', 'left');

CREATE TABLE "platform_role_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "role" "platform_role" NOT NULL,
  "province_id" uuid REFERENCES "provinces"("id") ON DELETE restrict,
  "district_id" uuid REFERENCES "districts"("id") ON DELETE restrict,
  "assigned_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "revoked_at" timestamp with time zone,
  CONSTRAINT "platform_roles_scope_chk" CHECK (
    ("role" = 'super_admin' AND "province_id" IS NULL AND "district_id" IS NULL)
    OR ("role" = 'province_admin' AND "province_id" IS NOT NULL AND "district_id" IS NULL)
    OR ("role" = 'district_admin' AND "province_id" IS NOT NULL AND "district_id" IS NOT NULL)
  ),
  CONSTRAINT "platform_roles_no_self_assign_chk" CHECK ("assigned_by_user_id" IS NULL OR "assigned_by_user_id" <> "user_id"),
  CONSTRAINT "platform_roles_revoked_active_chk" CHECK (("active" = true AND "revoked_at" IS NULL) OR ("active" = false))
);

CREATE UNIQUE INDEX "platform_roles_active_user_role_scope_uidx"
  ON "platform_role_assignments" ("user_id", "role", COALESCE("province_id", '00000000-0000-0000-0000-000000000000'::uuid), COALESCE("district_id", '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE "active" = true;
CREATE INDEX "platform_roles_user_active_idx" ON "platform_role_assignments" ("user_id", "active");
CREATE INDEX "platform_roles_scope_idx" ON "platform_role_assignments" ("role", "province_id", "district_id") WHERE "active" = true;

CREATE TABLE "group_categories" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" varchar(80) NOT NULL,
  "name_key" varchar(120) NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "position" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "group_categories_slug_url_safe_chk" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
CREATE UNIQUE INDEX "group_categories_slug_uidx" ON "group_categories" ("slug");
CREATE INDEX "group_categories_active_position_idx" ON "group_categories" ("active", "position");

CREATE TABLE "groups" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "slug" varchar(120) NOT NULL,
  "name" varchar(120) NOT NULL,
  "description" varchar(1000) NOT NULL,
  "category_id" uuid NOT NULL REFERENCES "group_categories"("id") ON DELETE restrict,
  "creator_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "province_id" uuid NOT NULL REFERENCES "provinces"("id") ON DELETE restrict,
  "district_id" uuid REFERENCES "districts"("id") ON DELETE restrict,
  "scope" "group_scope" NOT NULL,
  "status" "group_status" DEFAULT 'draft' NOT NULL,
  "member_count" integer DEFAULT 0 NOT NULL,
  "post_count" integer DEFAULT 0 NOT NULL,
  "rejection_reason" varchar(1000),
  "submitted_at" timestamp with time zone,
  "approved_at" timestamp with time zone,
  "approved_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "groups_public_id_uidx" UNIQUE ("public_id"),
  CONSTRAINT "groups_slug_uidx" UNIQUE ("slug"),
  CONSTRAINT "groups_slug_url_safe_chk" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT "groups_scope_district_consistency_chk" CHECK (
    ("scope" = 'province' AND "district_id" IS NULL)
    OR ("scope" = 'district' AND "district_id" IS NOT NULL)
  ),
  CONSTRAINT "groups_member_count_nonnegative_chk" CHECK ("member_count" >= 0),
  CONSTRAINT "groups_post_count_nonnegative_chk" CHECK ("post_count" >= 0)
);
CREATE INDEX "groups_visible_province_idx" ON "groups" ("province_id", "status", "created_at", "public_id");
CREATE INDEX "groups_visible_district_idx" ON "groups" ("province_id", "district_id", "status", "created_at", "public_id");
CREATE INDEX "groups_creator_status_idx" ON "groups" ("creator_user_id", "status", "created_at");
CREATE INDEX "groups_category_idx" ON "groups" ("category_id", "status", "created_at");

CREATE TABLE "group_status_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "group_id" uuid NOT NULL REFERENCES "groups"("id") ON DELETE cascade,
  "from_status" "group_status",
  "to_status" "group_status" NOT NULL,
  "actor_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "reason" varchar(1000),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX "group_status_history_group_created_idx" ON "group_status_history" ("group_id", "created_at");

CREATE TABLE "group_memberships" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "group_id" uuid NOT NULL REFERENCES "groups"("id") ON DELETE cascade,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "role" "group_membership_role" DEFAULT 'member' NOT NULL,
  "status" "group_membership_status" DEFAULT 'active' NOT NULL,
  "joined_at" timestamp with time zone DEFAULT now() NOT NULL,
  "ended_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "group_memberships_ended_status_chk" CHECK (
    ("status" = 'active' AND "ended_at" IS NULL)
    OR ("status" <> 'active' AND "ended_at" IS NOT NULL)
  )
);
CREATE UNIQUE INDEX "group_memberships_one_active_uidx" ON "group_memberships" ("group_id", "user_id") WHERE "status" = 'active';
CREATE INDEX "group_memberships_group_status_idx" ON "group_memberships" ("group_id", "status", "role");
CREATE INDEX "group_memberships_user_status_idx" ON "group_memberships" ("user_id", "status", "joined_at");

ALTER TABLE "posts" ADD COLUMN "group_id" uuid REFERENCES "groups"("id") ON DELETE SET NULL;
CREATE INDEX "posts_group_feed_idx" ON "posts" ("group_id", "status", "published_at", "public_id") WHERE "group_id" IS NOT NULL;

INSERT INTO "group_categories" ("slug", "name_key", "position")
VALUES
  ('local-life', 'groups.categories.localLife', 10),
  ('sports', 'groups.categories.sports', 20),
  ('culture', 'groups.categories.culture', 30),
  ('parents', 'groups.categories.parents', 40),
  ('help-and-solidarity', 'groups.categories.helpAndSolidarity', 50),
  ('hobbies', 'groups.categories.hobbies', 60)
ON CONFLICT ("slug") DO UPDATE
SET "name_key" = EXCLUDED."name_key",
    "position" = EXCLUDED."position",
    "active" = true,
    "updated_at" = now();
