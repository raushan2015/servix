-- AlterTable
ALTER TABLE "chat_message" ADD COLUMN "attachments" JSONB NOT NULL DEFAULT '[]';
