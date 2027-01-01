import { createHmac, timingSafeEqual } from "node:crypto";

// The Shopify app instance does not expose its HMAC verifier. Mirror its
// app-proxy checks here for the fallback path only.
const CLOCK_TOLERANCE_SECONDS = 90;

function matchesSignature(params, secret) {
  const query = Object.fromEntries(params.entries());
  const signature = query.signature;
  delete query.signature;
  delete query.hmac;
  if (!signature || !/^[0-9a-f]{64}$/i.test(signature)) return false;

  const timestamp = Number(query.timestamp);
  if (!query.timestamp || !Number.isFinite(timestamp)) return false;
  if (Math.abs(Math.trunc(Date.now() / 1000) - timestamp) > CLOCK_TOLERANCE_SECONDS) return false;

  const message = Object.entries(query)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => key + "=" + value)
    .join("");
  const expected = createHmac("sha256", secret).update(message).digest();
  return timingSafeEqual(Buffer.from(signature, "hex"), expected);
}

/** Return the signed shop, or null when the request cannot be verified. */
export function getVerifiedAppProxyShop(request) {
  try {
    const secret = process.env.SHOPIFY_API_SECRET || "";
    if (!secret) return null;
    const url = new URL(request.url);
    const params = new URLSearchParams(url.search);
    const shop = params.get("shop");
    if (!shop || shop.trim().toLowerCase() === "__global__") return null;
    // Avoid ambiguity between the first and last value of a repeated parameter.
    if (params.getAll("shop").length !== 1 || params.getAll("signature").length !== 1) return null;

    if (!params.get("index")) params.delete("index");
    if (matchesSignature(params, secret)) return shop;

    const cleanPath = url.pathname.replace(/^\//, "").replace(/\/$/, "").replaceAll("/", ".");
    const data = "routes%2F" + cleanPath;
    for (const suffix of ["", "._index"]) {
      const candidate = new URLSearchParams("?_data=" + data + suffix + "&" + url.search.replace(/^\?/, ""));
      if (matchesSignature(candidate, secret)) return shop;
    }
    return null;
  } catch {
    return null;
  }
}
