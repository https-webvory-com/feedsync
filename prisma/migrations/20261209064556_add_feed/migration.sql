-- CreateTable
CREATE TABLE "Feed" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "filterJson" TEXT NOT NULL DEFAULT '{}',
    "rulesJson" TEXT NOT NULL DEFAULT '[]',
    "lastScore" INTEGER,
    "lastItemCount" INTEGER,
    "lastGeneratedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "Feed_shop_key" ON "Feed"("shop");

-- CreateIndex
CREATE UNIQUE INDEX "Feed_token_key" ON "Feed"("token");
