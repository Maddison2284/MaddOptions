/** @type {import("@react-router/dev/config").Config} */
export default {
  // React Router rejects action POSTs (including single-fetch .data requests)
  // whose Origin header doesn't match the request URL's origin. Behind Replit's
  // proxy, TLS ends before the app, so react-router-serve builds request.url as
  // http://<host> while the embedded admin sends Origin: https://<host>. That
  // made every admin action in production fail with HTTP 400 "Unexpected Server
  // Error". Allow the app's own public hosts (compared by host, exact match).
  // Any other Origin is still rejected, so CSRF protection stays on.
  allowedActionOrigins: ["maddoptions.com", "madd-options.replit.app"],
  future: {
    // Enables root middleware, used to give every request its own shop context
    // (see app/root.jsx and app/shop-context.server.js).
    v8_middleware: true,
  },
};
