-- AlterEnum
ALTER TYPE "DesignPlacement" ADD VALUE 'LEFT_CHEST';
ALTER TYPE "DesignPlacement" ADD VALUE 'BACK_NECK';

-- AlterTable
ALTER TABLE "BusinessSetting" ADD COLUMN     "customizer" JSONB;

-- AlterTable
ALTER TABLE "CustomizationRequest" ADD COLUMN     "colorHex" TEXT;

-- AlterTable
ALTER TABLE "CustomizationImage" ADD COLUMN     "placement" "DesignPlacement",
ADD COLUMN     "isSketch" BOOLEAN NOT NULL DEFAULT false;
