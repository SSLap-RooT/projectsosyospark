CREATE TABLE "post_friend_tags" (
  "post_id" uuid NOT NULL,
  "tagged_user_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "post_friend_tags_pk" PRIMARY KEY("post_id", "tagged_user_id"),
  CONSTRAINT "post_friend_tags_post_fk" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE,
  CONSTRAINT "post_friend_tags_user_fk" FOREIGN KEY ("tagged_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
);

CREATE INDEX "post_friend_tags_user_idx"
  ON "post_friend_tags" ("tagged_user_id", "created_at");

CREATE TABLE "post_business_tags" (
  "post_id" uuid NOT NULL,
  "organization_profile_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "post_business_tags_pk" PRIMARY KEY("post_id", "organization_profile_id"),
  CONSTRAINT "post_business_tags_post_fk" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE,
  CONSTRAINT "post_business_tags_profile_fk" FOREIGN KEY ("organization_profile_id") REFERENCES "organization_profiles"("id") ON DELETE RESTRICT
);

CREATE INDEX "post_business_tags_profile_idx"
  ON "post_business_tags" ("organization_profile_id", "created_at");
