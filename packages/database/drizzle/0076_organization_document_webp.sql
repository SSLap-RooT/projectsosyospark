ALTER TABLE "organization_documents" DROP CONSTRAINT "organization_documents_mime_chk";--> statement-breakpoint
ALTER TABLE "organization_documents" ADD CONSTRAINT "organization_documents_mime_chk" CHECK ("mime_type" IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp'));
