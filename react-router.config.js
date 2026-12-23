/** @type {import("@react-router/dev/config").Config} */
export default {
  future: {
    // Enables root middleware, used to give every request its own shop context
    // (see app/root.jsx and app/shop-context.server.js).
    v8_middleware: true,
  },
};
