-- CreateTable
CREATE TABLE "email_attachment" (
    "id" TEXT NOT NULL,
    "batch" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "content" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_attachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "email_attachment_batch_idx" ON "email_attachment"("batch");
