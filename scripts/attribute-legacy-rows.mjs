// Attribute legacy rows (shop IS NULL) to one store, or list them.
//   node scripts/attribute-legacy-rows.mjs --list
//   node scripts/attribute-legacy-rows.mjs --shop=example.myshopify.com [--dry-run]
//   node scripts/attribute-legacy-rows.mjs --shop=... --only=OptionSet,SizeChart
// Only rows whose shop is NULL are changed. Run against the production DATABASE_URL
// only after a backup and after Dustin confirms which store owns the legacy data.
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const m = a.match(/^--([^=]+)(?:=(.*))?$/);
    return m ? [m[1], m[2] ?? true] : [a, true];
  }),
);
const TABLES = ["OptionSet", "ProductOptionSet", "SizeChart", "AppSetting", "TranslationLocale"];
const only = args.only ? String(args.only).split(",").map((s) => s.trim()) : TABLES;

async function main() {
  for (const t of TABLES) {
    const [{ count }] = await prisma.$queryRawUnsafe(
      'SELECT count(*)::int AS count FROM "' + t + '" WHERE "shop" IS NULL',
    );
    console.log(t + ": " + count + " unattributed row(s)");
  }
  if (args.list || !args.shop) return;

  const shop = String(args.shop).trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop)) throw new Error("Not a myshopify domain: " + shop);

  for (const t of only) {
    if (!TABLES.includes(t)) throw new Error("Unknown table " + t);
    if (args["dry-run"]) {
      console.log("[dry-run] would attribute " + t + " rows to " + shop);
      continue;
    }
    const n = await prisma.$executeRawUnsafe('UPDATE "' + t + '" SET "shop" = $1 WHERE "shop" IS NULL', shop);
    console.log(t + ": attributed " + n + " row(s) to " + shop);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
