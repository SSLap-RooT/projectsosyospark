ALTER TABLE "event_auctions"
  ADD COLUMN "organization_description" varchar(8000),
  ADD COLUMN "required_facilities" jsonb DEFAULT '{}'::jsonb NOT NULL;

CREATE TABLE "auction_code_holder_benefits" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "auction_id" uuid NOT NULL REFERENCES "event_auctions"("id") ON DELETE cascade,
  "position" integer DEFAULT 0 NOT NULL,
  "title" varchar(160) NOT NULL,
  "description" varchar(1000) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "auction_code_holder_benefits_position_chk" CHECK ("position" >= 0),
  CONSTRAINT "auction_code_holder_benefits_title_chk" CHECK (char_length(btrim("title")) > 0),
  CONSTRAINT "auction_code_holder_benefits_description_chk" CHECK (char_length(btrim("description")) > 0)
);

CREATE INDEX "auction_code_holder_benefits_auction_idx"
  ON "auction_code_holder_benefits" ("auction_id", "position", "id");
