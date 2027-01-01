/**
 * Linked add-on variant pricing (Option B).
 *
 * Only a choice (or field) that a merchant linked to one of their own Shopify
 * variants charges extra, and the price shown is always that variant's real
 * price, looked up server-side through the Admin API. Free-typed prices
 * (OptionChoice.priceValue / OptionField.priceValue) are never charged.
 *
 * No schema change: choice links live in OptionChoice.linkedVariantId, and a
 * field-level link lives in OptionField.configJson as "linkedVariantId".
 */

export function numericVariantId(value) {
  if (value === null || value === undefined) return "";
  const m = String(value).trim().match(/(\d+)\s*$/);
  return m ? m[1] : "";
}

export function variantGid(value) {
  const n = numericVariantId(value);
  return n ? "gid://shopify/ProductVariant/" + n : "";
}

function parseJson(value, fallback = {}) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

/** Field-level linked variant id stored in OptionField.configJson. */
export function fieldLinkedVariantId(field) {
  const cfg = parseJson(field?.configJson, {});
  return cfg && cfg.linkedVariantId ? String(cfg.linkedVariantId) : "";
}

/** All linked variant GIDs referenced by an option set (choices + fields). */
export function collectLinkedVariantIds(optionSet) {
  const ids = new Set();
  for (const field of optionSet?.fields || []) {
    const fieldId = variantGid(fieldLinkedVariantId(field));
    if (fieldId) ids.add(fieldId);
    for (const choice of field.choices || []) {
      const id = variantGid(choice.linkedVariantId);
      if (id) ids.add(id);
    }
  }
  return [...ids];
}

export const LINKED_VARIANTS_QUERY = [
  "#graphql",
  "query MaddOptionsLinkedVariants($ids: [ID!]!) {",
  "  nodes(ids: $ids) {",
  "    ... on ProductVariant {",
  "      id",
  "      title",
  "      displayName",
  "      price",
  "      availableForSale",
  "      product { title }",
  "    }",
  "  }",
  "}",
].join("\n");

/**
 * Look up linked variants in the shop. Returns a map keyed by numeric id:
 *   { id, title, price, available }
 * A requested id missing from the result (deleted variant) maps to
 *   { id, missing: true }.
 * Returns null when the lookup could not be done (no admin client / API error),
 * so callers can tell "unknown" apart from "deleted".
 */
export async function fetchLinkedVariants(admin, ids) {
  if (!ids.length) return {};
  if (!admin) return null;
  try {
    const res = await admin.graphql(LINKED_VARIANTS_QUERY, { variables: { ids } });
    const json = await res.json();
    if (json?.errors || !Array.isArray(json?.data?.nodes)) return null;
    const map = {};
    for (const node of json.data.nodes) {
      if (!node || !node.id) continue;
      const n = numericVariantId(node.id);
      const productTitle = node.product?.title || "";
      const variantTitle = node.title && node.title !== "Default Title" ? node.title : "";
      map[n] = {
        id: n,
        title: node.displayName || [productTitle, variantTitle].filter(Boolean).join(" - "),
        price: node.price ?? null,
        available: node.availableForSale !== false,
      };
    }
    for (const gid of ids) {
      const n = numericVariantId(gid);
      if (!map[n]) map[n] = { id: n, missing: true };
    }
    return map;
  } catch {
    return null;
  }
}

function resolveLink(linkedVariantId, variantMap) {
  const n = numericVariantId(linkedVariantId);
  if (!n) return null;
  if (!variantMap) return { id: n, resolved: false };
  const v = variantMap[n];
  if (!v || v.missing) return { id: n, resolved: true, missing: true, available: false };
  return { id: n, resolved: true, title: v.title || "", price: v.price, available: v.available !== false };
}

/**
 * Apply linked-variant pricing to a normalized storefront option set (mutates
 * and returns it). Choice "price" and field "flatPrice" become the linked
 * variant's real price, or 0 when nothing is linked / the variant is gone.
 */
export function applyLinkedVariantPricing(normalizedOptionSet, variantMap) {
  if (!normalizedOptionSet) return normalizedOptionSet;
  for (const field of normalizedOptionSet.fields || []) {
    const fieldLink = resolveLink(field.config?.linkedVariantId, variantMap);
    field.linkedVariant = fieldLink;
    field.flatPrice = fieldLink && fieldLink.price != null && !fieldLink.missing ? Number(fieldLink.price) || 0 : 0;
    if (!fieldLink) field.priceMode = "none";
    for (const choice of field.choices || []) {
      const link = resolveLink(choice.linkedVariantId, variantMap);
      choice.linkedVariant = link;
      choice.price = link && link.price != null && !link.missing ? Number(link.price) || 0 : 0;
      if (!link) choice.priceMode = "none";
    }
  }
  normalizedOptionSet.pricingMode = "linked_variants";
  return normalizedOptionSet;
}
