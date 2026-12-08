-- AlterTable
ALTER TABLE "chat" ADD COLUMN     "modelId" TEXT,
ADD COLUMN     "modelProvider" TEXT;

-- AlterTable
ALTER TABLE "chat_message" ADD COLUMN     "model" TEXT;
