-- CreateTable
CREATE TABLE "server_setting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "server_setting_pkey" PRIMARY KEY ("key")
);
