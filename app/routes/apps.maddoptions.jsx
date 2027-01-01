import prisma from "../db.server";
import { authenticate } from "../shopify.server";
import { setCurrentShop } from "../shop-context.server.js";
import { getVerifiedAppProxyShop } from "../utils/app-proxy-signature.server.js";
import { generateUploadToken } from "./apps.maddoptions.upload";
import {
  applyLinkedVariantPricing,
  collectLinkedVariantIds,
  fetchLinkedVariants,
} from "../utils/linked-variant-pricing.server.js";

function parseJson(value, fallback = {}) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function slugify(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function normalizeOptionSet(optionSet) {
  if (!optionSet) return null;

  return {
    id: optionSet.id,
    name: optionSet.name,
    handle: slugify(optionSet.name),
    fields: (optionSet.fields || []).map((field) => ({
      id: field.id,
      label: field.label,
      type: field.type,
      isRequired: field.isRequired,
      helpText: field.helpText || "",
      placeholder: field.placeholder || "",
      flatPrice: field.priceValue ?? 0,
      priceMode: field.priceMode || "none",
      allowMultiple: !!field.allowMultiple,
      minSelect: field.minSelect ?? null,
      maxSelect: field.maxSelect ?? null,
      config: parseJson(field.configJson, {}),
      choices: (field.choices || [])
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((choice) => ({
          id: choice.id,
          label: choice.label,
          value: choice.value,
          price: choice.priceValue ?? 0,
          priceMode: choice.priceMode || "none",
          imageUrl: choice.imageUrl || "",
          colorHex: choice.colorHex || "",
          linkedVariantId: choice.linkedVariantId || "",
          config: parseJson(choice.configJson, {}),
        })),
    })),
    pricingMode: "variant_addons_with_properties",
  };
}

async function findOptionSet({ source, productId, optionSetId, optionSetHandle }) {
  if (source === "manual_option_set_id" && optionSetId) {
    return prisma.optionSet.findUnique({
      where: { id: Number(optionSetId) },
      include: {
        fields: {
          include: {
            choices: true,
          },
          orderBy: { sortOrder: "asc" },
        },
      },
    });
  }

  if (source === "manual_option_set_handle" && optionSetHandle) {
    const allSets = await prisma.optionSet.findMany({
      include: {
        fields: {
          include: {
            choices: true,
          },
          orderBy: { sortOrder: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return allSets.find((set) => slugify(set.name) === slugify(optionSetHandle)) || null;
  }

  if (!productId) {
    return null;
  }

  const rawProductId = String(productId).trim();
  const numericId = rawProductId.replace(/\D/g, "");
  const candidateIds = Array.from(
    new Set([
      rawProductId,
      ...(numericId ? [numericId, `gid://shopify/Product/${numericId}`] : []),
    ]),
  );

  const assignment = await prisma.productOptionSet.findFirst({
    where: {
      shopifyProductId: { in: candidateIds },
    },
    include: {
      optionSet: {
        include: {
          fields: {
            include: {
              choices: true,
            },
            orderBy: { sortOrder: "asc" },
          },
        },
      },
    },
  });

  return assignment?.optionSet || null;
}

function logError(error) {
  if (error instanceof Response) {
    return { status: error.status, statusText: error.statusText };
  }
  return error;
}

function markLinksUnavailable(normalized) {
  if (!normalized) return;
  applyLinkedVariantPricing(normalized, {});
  const unavailable = (link) => link ? { id: link.id, resolved: true, available: false } : null;
  for (const field of normalized.fields || []) {
    field.linkedVariant = unavailable(field.linkedVariant);
    for (const choice of field.choices || []) {
      choice.linkedVariant = unavailable(choice.linkedVariant);
    }
  }
}

export async function loader({ request }) {
  const shopParam = new URL(request.url).searchParams.get("shop") || "";
  try {
    let admin;
    let degraded = false;
    try {
      ({ admin } = await authenticate.public.appProxy(request));
    } catch (error) {
      if (!(error instanceof Response) || error.status < 500) throw error;
      console.error(
        "[MaddOptions app proxy] Authentication failed with server error (offline session lookup or refresh may have failed)",
        { shop: shopParam, status: error.status },
        logError(error),
      );
      const verifiedShop = getVerifiedAppProxyShop(request);
      if (!verifiedShop) {
        console.error("[MaddOptions app proxy] Fallback denied: app proxy signature could not be verified", { shop: shopParam });
        return jsonResponse(
          { ok: false, error: "Unauthorized app proxy request", optionSet: null },
          401,
        );
      }
      setCurrentShop(verifiedShop);
      admin = null;
      degraded = true;
    }

    const url = new URL(request.url);
    const source = url.searchParams.get("source") || "auto_product_assignment";
    const productId = url.searchParams.get("product_id");
    const optionSetId = url.searchParams.get("option_set_id");
    const optionSetHandle = url.searchParams.get("option_set_handle");

    if (source === "auto_product_assignment" && !productId) {
      return jsonResponse(
        {
          ok: false,
          error: "Missing product_id for auto product assignment",
          optionSet: null,
        },
        400,
      );
    }

    const numericProductId = productId ? productId.replace(/\D/g, "") : "";

    const [optionSet, themeSetting, allCharts, advancedSetting] = await Promise.all([
      findOptionSet({ source, productId, optionSetId, optionSetHandle }),
      prisma.appSetting.findUnique({ where: { key: "settings.theme" } }),
      prisma.sizeChart.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.appSetting.findUnique({ where: { key: "settings.advancedSettings" } }),
    ]);

    const themeData = parseJson(themeSetting?.valueJson, {});

    const shop = new URL(request.url).searchParams.get("shop") || "";
    const uploadToken = shop && !degraded ? generateUploadToken(shop) : "";

    /* find best matching size chart for this product */
    let sizeChart = null;
    if (allCharts.length > 0) {
      // 1. Direct product ID match (highest priority)
      const specific = allCharts.find(c => {
        const ids = parseJson(c.productIds, []);
        return ids.some(p => {
          const pid = typeof p === "string" ? p : (p?.id || "");
          if (!pid || pid.includes("/Collection/")) return false;
          return pid === productId || pid.replace(/\D/g, "") === numericProductId;
        });
      });

      // 2. Collection-based match — only query if there are collection-assigned charts and no direct match
      let collectionMatch = null;
      if (!specific && productId && admin) {
        const collectionCharts = allCharts.filter(c => {
          const ids = parseJson(c.productIds, []);
          return ids.some(p => (typeof p === "string" ? p : (p?.id || "")).includes("/Collection/"));
        });
        if (collectionCharts.length > 0) {
          try {
            const fullProductId = productId.startsWith("gid://") ? productId : `gid://shopify/Product/${numericProductId}`;
            const res = await admin.graphql(`
              #graphql
              query ProductCollections($id: ID!) {
                product(id: $id) {
                  collections(first: 50) { edges { node { id } } }
                }
              }
            `, { variables: { id: fullProductId } });
            const pJson = await res.json();
            const productCollectionIds = new Set(
              (pJson?.data?.product?.collections?.edges || []).map(e => e.node.id)
            );
            collectionMatch = collectionCharts.find(c => {
              const ids = parseJson(c.productIds, []);
              return ids.some(p => {
                const pid = typeof p === "string" ? p : (p?.id || "");
                return pid.includes("/Collection/") && productCollectionIds.has(pid);
              });
            });
          } catch { /* ignore — fall through to "all products" */ }
        }
      }

      // 3. "All products" fallback
      const allProd = allCharts.find(c => {
        const ids = parseJson(c.productIds, []);
        return ids.length === 0;
      });

      const match = specific || collectionMatch || allProd;
      if (match) {
        sizeChart = {
          title: match.title,
          units: match.units,
          showBoth: match.showBoth,
          columns: parseJson(match.columnsJson, []),
          rows: parseJson(match.rowsJson, []),
          note: match.note || "",
        };
      }
    }

    // Option B pricing: only merchant-linked variants charge extra, and the
    // storefront shows the linked variant's real price from the Admin API.
    const normalizedOptionSet = normalizeOptionSet(optionSet);
    if (normalizedOptionSet) {
      if (degraded) {
        markLinksUnavailable(normalizedOptionSet);
      } else {
        const linkedIds = collectLinkedVariantIds(optionSet);
        const variantMap = await fetchLinkedVariants(admin, linkedIds);
        applyLinkedVariantPricing(normalizedOptionSet, variantMap);
      }
    }

    return jsonResponse({
      ok: true,
      ...(degraded ? { degraded: true } : {}),
      source,
      productId: productId || null,
      optionSet: normalizedOptionSet,
      sizeChart,
      theme: {
        accentColor:     themeData.accentColor     || "#008060",
        accentTextColor: themeData.accentTextColor || "#ffffff",
        cornerRadius:    themeData.cornerRadius    || "rounded",
      },
      upload: shop && !degraded
        ? {
            shop,
            token: uploadToken,
            endpoint: `${(url.searchParams.get("path_prefix") || "/apps/maddoptions").replace(/\/+$/, "") || "/apps/maddoptions"}/upload`,
          }
        : null,
      settings: {
        conditionalLogic: parseJson(advancedSetting?.valueJson, {}).conditionalLogic !== false,
      },
    });
  } catch (error) {
    const status = error instanceof Response ? error.status : 500;
    console.error("[MaddOptions app proxy] Loader failed", { shop: shopParam, status }, logError(error));

    return jsonResponse(
      {
        ok: false,
        error: status === 401 ? "Unauthorized app proxy request" : "Server error",
        details: String(error),
        optionSet: null,
      },
      status,
    );
  }
}
