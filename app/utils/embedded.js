import { useEffect, useState } from "react";

const EMBEDDED_PARAMS = ["shop", "host", "embedded", "id_token", "locale"];

function pickerReady() {
  return typeof window !== "undefined" && typeof window.shopify?.resourcePicker === "function";
}

function isFramed() {
  try {
    return typeof window !== "undefined" && window.top !== window.self;
  } catch {
    // Cross-origin parent: access throws, which means we are framed.
    return true;
  }
}

/**
 * Whether Shopify's App Bridge resource picker can be used.
 *
 * App Bridge loads asynchronously, so a single check on mount can run before
 * `window.shopify` exists. This re-checks for a few seconds. Inside the
 * Shopify admin iframe the picker is always available, so framed pages report
 * it as available right away.
 */
export function useHasResourcePicker() {
  const [hasPicker, setHasPicker] = useState(false);

  useEffect(() => {
    if (pickerReady() || isFramed()) {
      setHasPicker(true);
      return undefined;
    }
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      if (pickerReady()) {
        setHasPicker(true);
        clearInterval(timer);
      } else if (tries >= 50) {
        clearInterval(timer);
      }
    }, 100);
    return () => clearInterval(timer);
  }, []);

  return hasPicker;
}

/**
 * Copy the embedded-app query params (shop, host, ...) from the current page
 * onto an app URL, so requests keep their Shopify context.
 */
export function withEmbeddedParams(path) {
  if (typeof window === "undefined") return path;
  const current = new URLSearchParams(window.location.search);
  const url = new URL(path, window.location.origin);
  for (const key of EMBEDDED_PARAMS) {
    const value = current.get(key);
    if (value !== null && !url.searchParams.has(key)) url.searchParams.set(key, value);
  }
  return url.pathname + url.search + url.hash;
}

/**
 * Keep Shopify's embedded query params on same-origin link clicks that would
 * otherwise drop them (plain <a href="/app/..."> links). Without this, a full
 * document navigation inside the admin iframe can lose shop/host.
 */
export function installEmbeddedLinkParams() {
  if (typeof document === "undefined" || document.__moEmbeddedLinks) return;
  document.__moEmbeddedLinks = true;
  document.addEventListener(
    "click",
    (event) => {
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      let url;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      const next = withEmbeddedParams(url.pathname + url.search + url.hash);
      if (next !== url.pathname + url.search + url.hash) anchor.setAttribute("href", next);
    },
    true,
  );
}
