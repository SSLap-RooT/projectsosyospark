CREATE TYPE "public"."organization_type" AS ENUM('business', 'municipality', 'university', 'institution');--> statement-breakpoint
CREATE TYPE "public"."organization_status" AS ENUM('draft', 'pending_approval', 'active', 'rejected', 'changes_requested', 'suspended', 'closed');--> statement-breakpoint
CREATE TYPE "public"."organization_document_type" AS ENUM('tax_certificate', 'official_authorization', 'registration_document', 'other');--> statement-breakpoint
CREATE TYPE "public"."organization_document_status" AS ENUM('pending', 'accepted', 'rejected', 'superseded');--> statement-breakpoint
CREATE TYPE "public"."organization_membership_role" AS ENUM('owner', 'admin', 'staff');--> statement-breakpoint
CREATE TYPE "public"."organization_membership_status" AS ENUM('pending', 'active', 'rejected', 'revoked');--> statement-breakpoint

CREATE TABLE "organizations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "type" "organization_type" NOT NULL,
  "legal_name" varchar(160) NOT NULL,
  "registration_number" varchar(80),
  "tax_number_hash" varchar(128),
  "status" "organization_status" DEFAULT 'draft' NOT NULL,
  "owner_user_id" uuid NOT NULL,
  "rejection_reason" varchar(1000),
  "submitted_at" timestamp with time zone,
  "approved_at" timestamp with time zone,
  "approved_by_user_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE TABLE "organization_profiles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "slug" varchar(160) NOT NULL,
  "display_name" varchar(160) NOT NULL,
  "description" varchar(2000),
  "province_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "address_text" varchar(500),
  "public_phone" varchar(40),
  "public_email" varchar(320),
  "website_url" varchar(500),
  "status" "organization_status" DEFAULT 'draft' NOT NULL,
  "rejection_reason" varchar(1000),
  "submitted_at" timestamp with time zone,
  "approved_at" timestamp with time zone,
  "approved_by_user_id" uuid,
  "follower_count" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE TABLE "organization_documents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "profile_id" uuid,
  "document_type" "organization_document_type" NOT NULL,
  "storage_key" varchar(512) NOT NULL,
  "mime_type" varchar(128) NOT NULL,
  "size_bytes" integer NOT NULL,
  "sha256" varchar(64) NOT NULL,
  "status" "organization_document_status" DEFAULT 'pending' NOT NULL,
  "uploaded_by_user_id" uuid NOT NULL,
  "reviewed_by_user_id" uuid,
  "reviewed_at" timestamp with time zone,
  "rejection_reason" varchar(1000),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE TABLE "organization_memberships" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "profile_id" uuid,
  "user_id" uuid NOT NULL,
  "role" "organization_membership_role" NOT NULL,
  "status" "organization_membership_status" DEFAULT 'active' NOT NULL,
  "invited_by_user_id" uuid,
  "approved_by_user_id" uuid,
  "approved_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE TABLE "organization_invitations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "profile_id" uuid,
  "email_normalized" varchar(320) NOT NULL,
  "role" "organization_membership_role" NOT NULL,
  "token_hash" varchar(128) NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "accepted_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "invited_by_user_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE TABLE "organization_status_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid,
  "profile_id" uuid,
  "from_status" "organization_status",
  "to_status" "organization_status" NOT NULL,
  "actor_user_id" uuid NOT NULL,
  "reason" varchar(1000),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE TABLE "organization_follows" (
  "organization_profile_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

ALTER TABLE "organizations" ADD CONSTRAINT "organizations_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_approved_by_user_id_users_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_profiles" ADD CONSTRAINT "organization_profiles_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_profiles" ADD CONSTRAINT "organization_profiles_province_id_provinces_id_fk" FOREIGN KEY ("province_id") REFERENCES "public"."provinces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_profiles" ADD CONSTRAINT "organization_profiles_district_id_districts_id_fk" FOREIGN KEY ("district_id") REFERENCES "public"."districts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_profiles" ADD CONSTRAINT "organization_profiles_approved_by_user_id_users_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_documents" ADD CONSTRAINT "organization_documents_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_documents" ADD CONSTRAINT "organization_documents_profile_id_organization_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."organization_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_documents" ADD CONSTRAINT "organization_documents_uploaded_by_user_id_users_id_fk" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_documents" ADD CONSTRAINT "organization_documents_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_profile_id_organization_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."organization_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_invited_by_user_id_users_id_fk" FOREIGN KEY ("invited_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_approved_by_user_id_users_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_invitations" ADD CONSTRAINT "organization_invitations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_invitations" ADD CONSTRAINT "organization_invitations_profile_id_organization_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."organization_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_invitations" ADD CONSTRAINT "organization_invitations_invited_by_user_id_users_id_fk" FOREIGN KEY ("invited_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_status_history" ADD CONSTRAINT "organization_status_history_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_status_history" ADD CONSTRAINT "organization_status_history_profile_id_organization_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."organization_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_status_history" ADD CONSTRAINT "organization_status_history_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_follows" ADD CONSTRAINT "organization_follows_organization_profile_id_organization_profiles_id_fk" FOREIGN KEY ("organization_profile_id") REFERENCES "public"."organization_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_follows" ADD CONSTRAINT "organization_follows_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint

CREATE UNIQUE INDEX "organizations_public_id_uidx" ON "organizations" USING btree ("public_id");--> statement-breakpoint
CREATE INDEX "organizations_owner_status_idx" ON "organizations" USING btree ("owner_user_id","status","created_at");--> statement-breakpoint
CREATE INDEX "organizations_status_type_idx" ON "organizations" USING btree ("status","type","submitted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_profiles_public_id_uidx" ON "organization_profiles" USING btree ("public_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_profiles_slug_uidx" ON "organization_profiles" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "organization_profiles_visible_province_idx" ON "organization_profiles" USING btree ("province_id","status","created_at","public_id");--> statement-breakpoint
CREATE INDEX "organization_profiles_visible_district_idx" ON "organization_profiles" USING btree ("province_id","district_id","status","created_at","public_id");--> statement-breakpoint
CREATE INDEX "organization_profiles_org_status_idx" ON "organization_profiles" USING btree ("organization_id","status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_documents_public_id_uidx" ON "organization_documents" USING btree ("public_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_documents_storage_key_uidx" ON "organization_documents" USING btree ("storage_key");--> statement-breakpoint
CREATE INDEX "organization_documents_org_status_idx" ON "organization_documents" USING btree ("organization_id","status","created_at");--> statement-breakpoint
CREATE INDEX "organization_documents_profile_status_idx" ON "organization_documents" USING btree ("profile_id","status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_memberships_one_active_scope_uidx" ON "organization_memberships" USING btree ("organization_id", coalesce("profile_id", '00000000-0000-0000-0000-000000000000'::uuid), "user_id") WHERE "status" = 'active';--> statement-breakpoint
CREATE INDEX "organization_memberships_org_user_status_idx" ON "organization_memberships" USING btree ("organization_id","user_id","status");--> statement-breakpoint
CREATE INDEX "organization_memberships_profile_user_status_idx" ON "organization_memberships" USING btree ("profile_id","user_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_invitations_public_id_uidx" ON "organization_invitations" USING btree ("public_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_invitations_token_hash_uidx" ON "organization_invitations" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "organization_invitations_org_active_idx" ON "organization_invitations" USING btree ("organization_id","email_normalized","expires_at");--> statement-breakpoint
CREATE INDEX "organization_status_history_org_created_idx" ON "organization_status_history" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "organization_status_history_profile_created_idx" ON "organization_status_history" USING btree ("profile_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_follows_profile_user_uidx" ON "organization_follows" USING btree ("organization_profile_id","user_id");--> statement-breakpoint
CREATE INDEX "organization_follows_user_created_idx" ON "organization_follows" USING btree ("user_id","created_at");--> statement-breakpoint

ALTER TABLE "organization_profiles" ADD CONSTRAINT "organization_profiles_slug_url_safe_chk" CHECK ("organization_profiles"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');--> statement-breakpoint
ALTER TABLE "organization_profiles" ADD CONSTRAINT "organization_profiles_follower_count_nonnegative_chk" CHECK ("organization_profiles"."follower_count" >= 0);--> statement-breakpoint
ALTER TABLE "organization_documents" ADD CONSTRAINT "organization_documents_size_bytes_chk" CHECK ("organization_documents"."size_bytes" > 0);--> statement-breakpoint
ALTER TABLE "organization_documents" ADD CONSTRAINT "organization_documents_mime_chk" CHECK ("organization_documents"."mime_type" IN ('application/pdf', 'image/jpeg', 'image/png'));--> statement-breakpoint
ALTER TABLE "organization_documents" ADD CONSTRAINT "organization_documents_sha256_chk" CHECK ("organization_documents"."sha256" ~ '^[a-f0-9]{64}$');--> statement-breakpoint
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_owner_org_only_chk" CHECK ("organization_memberships"."role" <> 'owner' OR "organization_memberships"."profile_id" IS NULL);--> statement-breakpoint
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_revoked_status_chk" CHECK (("organization_memberships"."status" = 'revoked' AND "organization_memberships"."revoked_at" IS NOT NULL) OR ("organization_memberships"."status" <> 'revoked'));--> statement-breakpoint
ALTER TABLE "organization_invitations" ADD CONSTRAINT "organization_invitations_no_owner_chk" CHECK ("organization_invitations"."role" <> 'owner');--> statement-breakpoint
ALTER TABLE "organization_status_history" ADD CONSTRAINT "organization_status_history_target_chk" CHECK (("organization_status_history"."organization_id" IS NOT NULL) OR ("organization_status_history"."profile_id" IS NOT NULL));
