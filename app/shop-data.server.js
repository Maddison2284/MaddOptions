import prisma from "./db.server.js";
import { normalizeShop, runAsShop } from "./shop-context.server.js";

/**
 * Delete all app data that belongs to ONE shop (option sets and their fields,
 * choices and assignments, size charts, settings, translations, sessions).
 * Other shops' data is never touched. Legacy rows with shop = NULL are not
 * touched either.
 */
export async function deleteShopData(shopDomain) {
  const shop = normalizeShop(shopDomain);
  if (!shop) throw new Error("deleteShopData: missing shop");

  return runAsShop(shop, async () => {
    const deleted = {};
    // Cascades remove OptionField, OptionChoice and ProductOptionSet rows of these sets.
    deleted.optionSets = (await prisma.optionSet.deleteMany({ where: { shop } })).count;
    // Assignments owned by this shop that pointed at another shop's set (shouldn't exist).
    deleted.assignments = (await prisma.productOptionSet.deleteMany({ where: { shop } })).count;
    deleted.sizeCharts = (await prisma.sizeChart.deleteMany({ where: { shop } })).count;
    // Only this shop's settings; app-wide ("__global__") settings are kept.
    deleted.settings = (await prisma.appSetting.deleteMany({ where: { shop } })).count;
    // Cascades remove TranslationEntry rows.
    deleted.translationLocales = (await prisma.translationLocale.deleteMany({ where: { shop } })).count;
    deleted.sessions = (await prisma.session.deleteMany({ where: { shop } })).count;
    return deleted;
  });
}
