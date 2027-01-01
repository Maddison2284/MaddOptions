import { PrismaClient, Prisma } from "@prisma/client";
import { getCurrentShop, isUnscoped } from "./shop-context.server.js";

/**
 * Store that owns app-wide settings (not merchant data), e.g. the early-bird counter.
 */
export const GLOBAL_SHOP = "__global__";

/** AppSetting keys that are app-wide rather than per store. */
const GLOBAL_SETTING_KEYS = new Set(["pricing.unlimited_early_bird_count"]);

/**
 * Models that carry a "shop" column and must always be scoped to one store.
 * OptionField, OptionChoice and TranslationEntry belong to a parent row and are
 * scoped through that parent.
 */
const SHOP_MODELS = new Set([
  "OptionSet",
  "ProductOptionSet",
  "SizeChart",
  "AppSetting",
  "TranslationLocale",
]);

const CHILD_PARENT = {
  OptionField: { fk: "optionSetId", parent: "optionSet", delegate: "optionSet" },
  OptionChoice: { fk: "fieldId", parent: "field", delegate: "optionField" },
  TranslationEntry: { fk: "localeId", parent: "locale", delegate: "translationLocale" },
};

/** Old single-column unique keys that became compound [shop, key] uniques. */
const COMPOUND_UNIQUE = {
  ProductOptionSet: { field: "shopifyProductId", name: "shop_shopifyProductId" },
  AppSetting: { field: "key", name: "shop_key" },
  TranslationLocale: { field: "code", name: "shop_code" },
};

const WHERE_OPS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "delete",
  "deleteMany",
  "upsert",
]);

export class MissingShopContextError extends Error {
  constructor(model, operation) {
    super(
      `Refusing ${model}.${operation}: no authenticated shop is set for this request.`,
    );
    this.name = "MissingShopContextError";
  }
}

function andWhere(where, extra) {
  if (!where || Object.keys(where).length === 0) return extra;
  return { AND: [where, extra] };
}

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function createScopedClient(base) {
  // Unscoped delegate access for ownership checks (never exposed to routes).
  const raw = (model) => base[model.charAt(0).toLowerCase() + model.slice(1)];

  async function parentIdsForShop(childModel, shop) {
    if (childModel === "OptionField") {
      const rows = await base.optionSet.findMany({ where: { shop }, select: { id: true } });
      return rows.map((r) => r.id);
    }
    if (childModel === "OptionChoice") {
      const rows = await base.optionField.findMany({
        where: { optionSet: { shop } },
        select: { id: true },
      });
      return rows.map((r) => r.id);
    }
    if (childModel === "TranslationEntry") {
      const rows = await base.translationLocale.findMany({ where: { shop }, select: { id: true } });
      return rows.map((r) => r.id);
    }
    return [];
  }

  async function parentBelongsToShop(childModel, parentId, shop) {
    if (parentId === undefined || parentId === null) return false;
    const { delegate, parent } = CHILD_PARENT[childModel];
    const where =
      childModel === "OptionChoice"
        ? { id: Number(parentId), [parent]: { optionSet: { shop } } }
        : { id: Number(parentId), [parent]: { shop } };
    const found = await raw(delegate).findFirst({ where, select: { id: true } });
    return !!found;
  }

  function notFound(model) {
    return new Prisma.PrismaClientKnownRequestError(
      `No ${model} found for this shop`,
      { code: "P2025", clientVersion: Prisma.prismaVersion.client },
    );
  }

  /** Rewrite legacy single-column unique selectors to the compound [shop, key]. */
  function rewriteUnique(model, where, shop) {
    const compound = COMPOUND_UNIQUE[model];
    if (!compound || !isPlainObject(where)) return where;
    if (Object.prototype.hasOwnProperty.call(where, compound.field) && !(compound.name in where)) {
      const { [compound.field]: value, ...rest } = where;
      const targetShop = model === "AppSetting" ? settingShopForKey(value, shop) : shop;
      return { ...rest, [compound.name]: { shop: targetShop, [compound.field]: value } };
    }
    return where;
  }

  function flattenCompound(model, where) {
  // findFirst/findMany/count/... take filter syntax, not compound unique selectors.
  const compound = COMPOUND_UNIQUE[model];
  if (!compound || !isPlainObject(where)) return where;
  if (isPlainObject(where[compound.name])) {
    const { [compound.name]: value, ...rest } = where;
    return { ...rest, ...value };
  }
  return where;
}

function scopeShopModelWhere(model, where, shop) {
    where = flattenCompound(model, where);
    if (model === "AppSetting") {
      // A store sees its own settings plus app-wide settings.
      return andWhere(where, { shop: { in: [shop, GLOBAL_SHOP] } });
    }
    return andWhere(where, { shop });
  }

  async function scopeChildWhere(model, where, shop) {
    const ids = await parentIdsForShop(model, shop);
    return andWhere(where, { [CHILD_PARENT[model].fk]: { in: ids } });
  }

  function settingShopForKey(key, shop) {
    return GLOBAL_SETTING_KEYS.has(key) ? GLOBAL_SHOP : shop;
  }

  async function scopeCreateData(model, data, shop) {
    if (!isPlainObject(data)) return data;
    if (SHOP_MODELS.has(model)) {
      if (model === "AppSetting") {
        return { ...data, shop: data.shop ?? settingShopForKey(data.key, shop) };
      }
      return { ...data, shop };
    }
    const child = CHILD_PARENT[model];
    if (child) {
      const parentId =
        data[child.fk] ??
        data[child.parent]?.connect?.id;
      if (!(await parentBelongsToShop(model, parentId, shop))) {
        throw notFound(model, "create");
      }
    }
    return data;
  }

  async function scopeNestedWrites(model, data, shop, pinShop = false) {
    // Nested creates of shop-owned rows (none today) and relation connects.
    if (!isPlainObject(data)) return data;
    const out = { ...data };
    if ("shop" in out && (SHOP_MODELS.has(model) || model in CHILD_PARENT)) {
      // Never let callers move a row to another shop. On create the shop was
      // just assigned by scopeCreateData, so pin it to the current shop instead.
      if (pinShop && SHOP_MODELS.has(model)) out.shop = model === "AppSetting" ? settingShopForKey(out.key, shop) : shop;
      else delete out.shop;
    }
    if (model === "ProductOptionSet") {
      for (const rel of ["optionSet"]) {
        const connectId = out[rel]?.connect?.id;
        if (connectId !== undefined) {
          const ok = await base.optionSet.findFirst({ where: { id: Number(connectId), shop }, select: { id: true } });
          if (!ok) throw notFound("OptionSet", "connect");
        }
      }
      if (out.optionSetId !== undefined && out.optionSetId !== null && typeof out.optionSetId === "number") {
        const ok = await base.optionSet.findFirst({ where: { id: out.optionSetId, shop }, select: { id: true } });
        if (!ok) throw notFound("OptionSet", "connect");
      }
    }
    return out;
  }

  return base.$extends({
    name: "shop-scoping",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const shop = getCurrentShop();
          const scoped = SHOP_MODELS.has(model) || model in CHILD_PARENT;

          if (!scoped) return query(args);

          if (!shop) {
            if (isUnscoped()) return query(args);
            throw new MissingShopContextError(model, operation);
          }

          args = args ?? {};

          const UNIQUE_OPS = new Set(["findUnique", "findUniqueOrThrow", "update", "delete", "upsert"]);

          if (WHERE_OPS.has(operation)) {
            if (UNIQUE_OPS.has(operation)) {
              // Unique selectors accept extra sibling filters (extendedWhereUnique).
              let where = rewriteUnique(model, args.where ?? {}, shop);
              if (SHOP_MODELS.has(model)) {
                if (model === "AppSetting" && operation === "upsert") {
                  const key = where.shop_key?.key ?? where.key;
                  where = { ...where, shop: settingShopForKey(key, shop) };
                } else if (model === "AppSetting") {
                  where = { ...where, shop: { in: [shop, GLOBAL_SHOP] } };
                } else {
                  where = { ...where, shop };
                }
              } else if (model === "OptionChoice") {
                where = { ...where, field: { optionSet: { shop } } };
              } else {
                where = { ...where, [CHILD_PARENT[model].parent]: { shop } };
              }
              args.where = where;
            } else if (SHOP_MODELS.has(model)) {
              if (operation === "updateMany" || operation === "deleteMany" || operation === "updateManyAndReturn") {
                // Bulk writes never touch app-wide settings.
                args.where = andWhere(args.where, { shop });
              } else {
                args.where = scopeShopModelWhere(model, args.where, shop);
              }
            } else {
              args.where = await scopeChildWhere(model, args.where, shop);
            }
          }

          if (operation === "create") {
            args.data = await scopeCreateData(model, args.data, shop);
            args.data = await scopeNestedWrites(model, args.data, shop, true);
            if (SHOP_MODELS.has(model) && model !== "AppSetting") args.data.shop = shop;
          }

          if (operation === "createMany" || operation === "createManyAndReturn") {
            const list = Array.isArray(args.data) ? args.data : [args.data];
            const next = [];
            for (const d of list) next.push(await scopeCreateData(model, d, shop));
            args.data = Array.isArray(args.data) ? next : next[0];
          }

          if (operation === "update" || operation === "updateMany" || operation === "updateManyAndReturn") {
            args.data = await scopeNestedWrites(model, args.data, shop);
          }

          if (operation === "upsert") {
            args.create = await scopeCreateData(model, args.create, shop);
            args.create = await scopeNestedWrites(model, args.create, shop, true);
            if (SHOP_MODELS.has(model) && model !== "AppSetting" && isPlainObject(args.create)) args.create.shop = shop;
            if (model === "AppSetting" && isPlainObject(args.create)) {
              args.create.shop = settingShopForKey(args.create.key, shop);
            }
            args.update = await scopeNestedWrites(model, args.update, shop);
          }

          return query(args);
        },
      },
    },
  });
}

let base;

if (process.env.NODE_ENV === "production") {
  base = new PrismaClient();
} else {
  if (!global.__prisma) {
    global.__prisma = new PrismaClient();
  }
  base = global.__prisma;
}

const prisma = global.__scopedPrisma ?? createScopedClient(base);
if (process.env.NODE_ENV !== "production") {
  global.__scopedPrisma = prisma;
}

export default prisma;
