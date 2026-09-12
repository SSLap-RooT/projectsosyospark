ALTER TYPE "payment_provider" ADD VALUE IF NOT EXISTS 'iyzico';
--> statement-breakpoint
ALTER TABLE "payment_intents" ADD COLUMN "redirect_url" text;
