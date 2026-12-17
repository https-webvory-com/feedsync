-- AlterTable
ALTER TABLE "GoogleConnection" ADD COLUMN     "dataSourceName" TEXT,
ADD COLUMN     "statusesGz" BYTEA,
ADD COLUMN     "statusesAt" TIMESTAMP(3);
