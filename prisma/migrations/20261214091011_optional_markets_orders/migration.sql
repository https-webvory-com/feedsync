-- AlterTable
ALTER TABLE "Feed" ADD COLUMN "localPricesGz" BLOB;

-- CreateTable
CREATE TABLE "SalesSnapshot" (
    "shop" TEXT NOT NULL PRIMARY KEY,
    "dataJson" TEXT NOT NULL,
    "fetchedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
