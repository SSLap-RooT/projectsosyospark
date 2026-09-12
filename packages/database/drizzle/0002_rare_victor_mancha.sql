CREATE TYPE "public"."post_media_type" AS ENUM('image');--> statement-breakpoint
CREATE TYPE "public"."post_media_upload_status" AS ENUM('pending', 'attached', 'abandoned');--> statement-breakpoint
CREATE TYPE "public"."post_scope" AS ENUM('province', 'district');--> statement-breakpoint
CREATE TYPE "public"."post_status" AS ENUM('published', 'deleted', 'hidden');--> statement-breakpoint
CREATE TYPE "public"."post_visibility" AS ENUM('public', 'same_city');--> statement-breakpoint
CREATE TABLE "post_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"storage_key" varchar(512) NOT NULL,
	"media_type" "post_media_type" NOT NULL,
	"mime_type" varchar(128) NOT NULL,
	"width" integer,
	"height" integer,
	"size_bytes" integer NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "post_media_position_chk" CHECK ("post_media"."position" >= 0 AND "post_media"."position" < 4),
	CONSTRAINT "post_media_size_bytes_chk" CHECK ("post_media"."size_bytes" > 0),
	CONSTRAINT "post_media_dimensions_chk" CHECK (
      ("post_media"."width" IS NULL AND "post_media"."height" IS NULL)
      OR ("post_media"."width" > 0 AND "post_media"."height" > 0)
    ),
	CONSTRAINT "post_media_image_mime_chk" CHECK ("post_media"."mime_type" IN ('image/jpeg', 'image/png', 'image/webp'))
);
--> statement-breakpoint
CREATE TABLE "post_media_uploads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"storage_key" varchar(512) NOT NULL,
	"media_type" "post_media_type" NOT NULL,
	"mime_type" varchar(128) NOT NULL,
	"width" integer,
	"height" integer,
	"size_bytes" integer NOT NULL,
	"status" "post_media_upload_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"attached_at" timestamp with time zone,
	CONSTRAINT "post_media_uploads_size_bytes_chk" CHECK ("post_media_uploads"."size_bytes" > 0),
	CONSTRAINT "post_media_uploads_image_mime_chk" CHECK ("post_media_uploads"."mime_type" IN ('image/jpeg', 'image/png', 'image/webp'))
);
--> statement-breakpoint
CREATE TABLE "posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"author_user_id" uuid NOT NULL,
	"province_id" uuid NOT NULL,
	"district_id" uuid,
	"scope" "post_scope" NOT NULL,
	"visibility" "post_visibility" DEFAULT 'public' NOT NULL,
	"body" varchar(2000),
	"status" "post_status" DEFAULT 'published' NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edited_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "posts_scope_district_consistency_chk" CHECK (("posts"."scope" = 'province' AND "posts"."district_id" IS NULL) OR ("posts"."scope" = 'district' AND "posts"."district_id" IS NOT NULL)),
	CONSTRAINT "posts_deleted_status_consistency_chk" CHECK (("posts"."status" = 'deleted' AND "posts"."deleted_at" IS NOT NULL) OR ("posts"."status" <> 'deleted'))
);
--> statement-breakpoint
ALTER TABLE "post_media" ADD CONSTRAINT "post_media_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_media_uploads" ADD CONSTRAINT "post_media_uploads_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_author_user_id_users_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_province_id_provinces_id_fk" FOREIGN KEY ("province_id") REFERENCES "public"."provinces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_district_id_districts_id_fk" FOREIGN KEY ("district_id") REFERENCES "public"."districts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "post_media_storage_key_uidx" ON "post_media" USING btree ("storage_key");--> statement-breakpoint
CREATE UNIQUE INDEX "post_media_post_position_uidx" ON "post_media" USING btree ("post_id","position");--> statement-breakpoint
CREATE INDEX "post_media_post_id_idx" ON "post_media" USING btree ("post_id");--> statement-breakpoint
CREATE UNIQUE INDEX "post_media_uploads_storage_key_uidx" ON "post_media_uploads" USING btree ("storage_key");--> statement-breakpoint
CREATE INDEX "post_media_uploads_owner_status_idx" ON "post_media_uploads" USING btree ("owner_user_id","status");--> statement-breakpoint
CREATE INDEX "post_media_uploads_created_idx" ON "post_media_uploads" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "posts_public_id_uidx" ON "posts" USING btree ("public_id");--> statement-breakpoint
CREATE INDEX "posts_author_created_idx" ON "posts" USING btree ("author_user_id","created_at");--> statement-breakpoint
CREATE INDEX "posts_feed_province_idx" ON "posts" USING btree ("province_id","status","published_at","id");--> statement-breakpoint
CREATE INDEX "posts_feed_district_idx" ON "posts" USING btree ("province_id","district_id","status","published_at","id");