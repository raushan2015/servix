-- AlterTable
ALTER TABLE "office_floor" ADD COLUMN     "previewImageUrl" TEXT;

-- AlterTable
ALTER TABLE "station" ADD COLUMN     "previewX" DOUBLE PRECISION,
ADD COLUMN     "previewY" DOUBLE PRECISION;
