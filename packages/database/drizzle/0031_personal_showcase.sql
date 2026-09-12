DO $$ BEGIN
  CREATE TYPE "showcase_item_type" AS ENUM('second_hand', 'handmade', 'new_unused');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "showcase_item_status" AS ENUM('draft', 'active', 'reserved', 'sold', 'archived', 'removed');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "showcase_delivery_method" AS ENUM('in_person', 'shipping', 'negotiable');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

ALTER TYPE "saved_entity_type" ADD VALUE IF NOT EXISTS 'showcase_item';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'showcase_message';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'showcase_moderation';
ALTER TYPE "notification_entity_type" ADD VALUE IF NOT EXISTS 'showcase_item';

ALTER TABLE "premium_entitlement_settings"
  ADD COLUMN IF NOT EXISTS "showcase_enabled" boolean DEFAULT true NOT NULL;

CREATE TABLE IF NOT EXISTS "showcase_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "owner_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "title" varchar(120) NOT NULL,
  "description" text NOT NULL,
  "item_type" "showcase_item_type" NOT NULL,
  "price_kurus" bigint NOT NULL,
  "status" "showcase_item_status" DEFAULT 'draft' NOT NULL,
  "province_id" uuid NOT NULL REFERENCES "provinces"("id"),
  "district_id" uuid NOT NULL REFERENCES "districts"("id"),
  "delivery_method" "showcase_delivery_method" DEFAULT 'negotiable' NOT NULL,
  "moderation_note" varchar(1000),
  "removed_by_user_id" uuid REFERENCES "users"("id"),
  "removed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "showcase_items_public_id_uidx" UNIQUE ("public_id"),
  CONSTRAINT "showcase_items_price_positive_chk" CHECK ("price_kurus" > 0),
  CONSTRAINT "showcase_items_title_len_chk" CHECK (char_length(btrim("title")) >= 3),
  CONSTRAINT "showcase_items_description_len_chk" CHECK (char_length(btrim("description")) >= 10)
);

CREATE INDEX IF NOT EXISTS "showcase_items_owner_status_idx"
  ON "showcase_items" ("owner_user_id", "status");
CREATE INDEX IF NOT EXISTS "showcase_items_owner_created_idx"
  ON "showcase_items" ("owner_user_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "showcase_items_province_status_idx"
  ON "showcase_items" ("province_id", "status", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "showcase_item_images" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "item_id" uuid NOT NULL REFERENCES "showcase_items"("id") ON DELETE cascade,
  "image_key" varchar(512) NOT NULL,
  "sort_order" smallint DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "showcase_item_images_item_order_uidx" UNIQUE ("item_id", "sort_order"),
  CONSTRAINT "showcase_item_images_sort_order_chk" CHECK ("sort_order" >= 0 AND "sort_order" < 5)
);

CREATE INDEX IF NOT EXISTS "showcase_item_images_item_idx"
  ON "showcase_item_images" ("item_id");

CREATE TABLE IF NOT EXISTS "showcase_conversations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "item_id" uuid NOT NULL REFERENCES "showcase_items"("id") ON DELETE restrict,
  "buyer_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "seller_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "last_message_at" timestamp with time zone,
  "last_message_preview" varchar(240),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "showcase_conversations_public_id_uidx" UNIQUE ("public_id"),
  CONSTRAINT "showcase_conversations_item_buyer_uidx" UNIQUE ("item_id", "buyer_user_id"),
  CONSTRAINT "showcase_conversations_not_self_chk" CHECK ("buyer_user_id" <> "seller_user_id")
);

CREATE INDEX IF NOT EXISTS "showcase_conversations_buyer_last_msg_idx"
  ON "showcase_conversations" ("buyer_user_id", "last_message_at" DESC);
CREATE INDEX IF NOT EXISTS "showcase_conversations_seller_last_msg_idx"
  ON "showcase_conversations" ("seller_user_id", "last_message_at" DESC);

CREATE TABLE IF NOT EXISTS "showcase_messages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "conversation_id" uuid NOT NULL REFERENCES "showcase_conversations"("id") ON DELETE cascade,
  "sender_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "body" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "showcase_messages_public_id_uidx" UNIQUE ("public_id"),
  CONSTRAINT "showcase_messages_body_len_chk" CHECK (char_length(btrim("body")) >= 1 AND char_length("body") <= 2000)
);

CREATE INDEX IF NOT EXISTS "showcase_messages_conversation_created_idx"
  ON "showcase_messages" ("conversation_id", "created_at" DESC, "public_id" DESC);

CREATE TABLE IF NOT EXISTS "showcase_conversation_reads" (
  "conversation_id" uuid NOT NULL REFERENCES "showcase_conversations"("id") ON DELETE cascade,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "last_read_at" timestamp with time zone DEFAULT now() NOT NULL,
  PRIMARY KEY ("conversation_id", "user_id")
);
