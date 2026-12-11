-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Feed" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "filterJson" TEXT NOT NULL DEFAULT '{}',
    "rulesJson" TEXT NOT NULL DEFAULT '[]',
    "settingsJson" TEXT NOT NULL DEFAULT '{}',
    "lastScore" INTEGER,
    "lastProductCount" INTEGER,
    "lastItemCount" INTEGER,
    "lastReadyPercent" INTEGER,
    "lastIssuesJson" TEXT NOT NULL DEFAULT '[]',
    "lastGeneratedAt" DATETIME,
    "itemsGz" BLOB,
    "xmlGz" BLOB,
    "syncStatus" TEXT NOT NULL DEFAULT 'idle',
    "syncError" TEXT,
    "syncStartedAt" DATETIME,
    "lastTruncated" BOOLEAN NOT NULL DEFAULT false,
    "isStale" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_Feed" ("createdAt", "filterJson", "id", "isStale", "itemsGz", "lastGeneratedAt", "lastIssuesJson", "lastItemCount", "lastProductCount", "lastReadyPercent", "lastScore", "lastTruncated", "rulesJson", "shop", "syncError", "syncStartedAt", "syncStatus", "token", "xmlGz") SELECT "createdAt", "filterJson", "id", "isStale", "itemsGz", "lastGeneratedAt", "lastIssuesJson", "lastItemCount", "lastProductCount", "lastReadyPercent", "lastScore", "lastTruncated", "rulesJson", "shop", "syncError", "syncStartedAt", "syncStatus", "token", "xmlGz" FROM "Feed";
DROP TABLE "Feed";
ALTER TABLE "new_Feed" RENAME TO "Feed";
CREATE UNIQUE INDEX "Feed_shop_key" ON "Feed"("shop");
CREATE UNIQUE INDEX "Feed_token_key" ON "Feed"("token");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

