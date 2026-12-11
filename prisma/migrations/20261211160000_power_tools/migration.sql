-- AlterTable
ALTER TABLE "Feed" ADD COLUMN "overridesGz" BLOB;

-- CreateTable
CREATE TABLE "FeedActivity" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "rows" INTEGER NOT NULL DEFAULT 0,
    "message" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "FeedActivity_shop_createdAt_idx" ON "FeedActivity"("shop", "createdAt");

