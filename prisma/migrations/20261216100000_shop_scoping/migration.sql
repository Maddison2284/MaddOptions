-- DropIndex
DROP INDEX "AppSetting_key_key";

-- DropIndex
DROP INDEX "ProductOptionSet_shopifyProductId_key";

-- DropIndex
DROP INDEX "TranslationLocale_code_key";

-- AlterTable
ALTER TABLE "AppSetting" ADD COLUMN     "shop" TEXT;

-- AlterTable
ALTER TABLE "OptionSet" ADD COLUMN     "shop" TEXT;

-- AlterTable
ALTER TABLE "ProductOptionSet" ADD COLUMN     "shop" TEXT;

-- AlterTable
ALTER TABLE "SizeChart" ADD COLUMN     "shop" TEXT;

-- AlterTable
ALTER TABLE "TranslationLocale" ADD COLUMN     "shop" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "AppSetting_shop_key_key" ON "AppSetting"("shop", "key");

-- CreateIndex
CREATE INDEX "OptionSet_shop_idx" ON "OptionSet"("shop");

-- CreateIndex
CREATE UNIQUE INDEX "ProductOptionSet_shop_shopifyProductId_key" ON "ProductOptionSet"("shop", "shopifyProductId");

-- CreateIndex
CREATE INDEX "SizeChart_shop_idx" ON "SizeChart"("shop");

-- CreateIndex
CREATE UNIQUE INDEX "TranslationLocale_shop_code_key" ON "TranslationLocale"("shop", "code");


-- Backfill (safe, automatic part):
--  * The early-bird counter is an app-wide promotion counter -> global row.
UPDATE "AppSetting" SET "shop" = '__global__'
  WHERE "shop" IS NULL AND "key" = 'pricing.unlimited_early_bird_count';
--  * Plan snapshots are already stored per shop in the key: "pricing.plan.<shop>".
UPDATE "AppSetting" SET "shop" = substring("key" FROM length('pricing.plan.') + 1)
  WHERE "shop" IS NULL AND "key" LIKE 'pricing.plan.%' AND length("key") > length('pricing.plan.');
--  * Every other existing row is left with shop = NULL on purpose. The Session
--    table cannot tell us who owned it: uninstall deletes a shop's sessions but
--    keeps its data, so "only one shop has a session" does not mean only one shop
--    ever created data. Rows with shop = NULL are invisible to every store (all
--    queries filter by the authenticated shop) and are attributed explicitly with
--    scripts/attribute-legacy-rows.mjs after checking who they belong to.
