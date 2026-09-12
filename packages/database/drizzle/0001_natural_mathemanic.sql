CREATE TYPE "public"."location_change_reason" AS ENUM('initial_selection', 'user_change', 'admin_override');--> statement-breakpoint
CREATE TABLE "districts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"province_id" uuid NOT NULL,
	"code" integer NOT NULL,
	"name" varchar(80) NOT NULL,
	"slug" varchar(80) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "districts_slug_url_safe_chk" CHECK ("districts"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE TABLE "provinces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" integer NOT NULL,
	"name" varchar(80) NOT NULL,
	"slug" varchar(80) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "provinces_slug_url_safe_chk" CHECK ("provinces"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE TABLE "user_location_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"previous_province_id" uuid,
	"previous_district_id" uuid,
	"new_province_id" uuid NOT NULL,
	"new_district_id" uuid NOT NULL,
	"reason" "location_change_reason" NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"province_id" uuid NOT NULL,
	"district_id" uuid NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"selected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "districts" ADD CONSTRAINT "districts_province_id_provinces_id_fk" FOREIGN KEY ("province_id") REFERENCES "public"."provinces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_location_history" ADD CONSTRAINT "user_location_history_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_location_history" ADD CONSTRAINT "user_location_history_previous_province_id_provinces_id_fk" FOREIGN KEY ("previous_province_id") REFERENCES "public"."provinces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_location_history" ADD CONSTRAINT "user_location_history_previous_district_id_districts_id_fk" FOREIGN KEY ("previous_district_id") REFERENCES "public"."districts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_location_history" ADD CONSTRAINT "user_location_history_new_province_id_provinces_id_fk" FOREIGN KEY ("new_province_id") REFERENCES "public"."provinces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_location_history" ADD CONSTRAINT "user_location_history_new_district_id_districts_id_fk" FOREIGN KEY ("new_district_id") REFERENCES "public"."districts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_locations" ADD CONSTRAINT "user_locations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_locations" ADD CONSTRAINT "user_locations_province_id_provinces_id_fk" FOREIGN KEY ("province_id") REFERENCES "public"."provinces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_locations" ADD CONSTRAINT "user_locations_district_id_districts_id_fk" FOREIGN KEY ("district_id") REFERENCES "public"."districts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "districts_code_uidx" ON "districts" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "districts_province_slug_uidx" ON "districts" USING btree ("province_id","slug");--> statement-breakpoint
CREATE INDEX "districts_province_id_idx" ON "districts" USING btree ("province_id");--> statement-breakpoint
CREATE UNIQUE INDEX "provinces_code_uidx" ON "provinces" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "provinces_slug_uidx" ON "provinces" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "user_location_history_user_changed_idx" ON "user_location_history" USING btree ("user_id","changed_at");--> statement-breakpoint
CREATE INDEX "user_location_history_new_geo_idx" ON "user_location_history" USING btree ("new_province_id","new_district_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_locations_one_active_uidx" ON "user_locations" USING btree ("user_id") WHERE "user_locations"."is_active" = true;--> statement-breakpoint
CREATE INDEX "user_locations_user_id_idx" ON "user_locations" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_locations_province_district_idx" ON "user_locations" USING btree ("province_id","district_id");