import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

if (
  process.env.HOST &&
  (!process.env.SHOPIFY_APP_URL ||
    process.env.SHOPIFY_APP_URL === process.env.HOST)
) {
  process.env.SHOPIFY_APP_URL = process.env.HOST;
  delete process.env.HOST;
}

const appUrl = process.env.SHOPIFY_APP_URL || "http://localhost";
const host = new URL(appUrl).hostname;
const port = Number(process.env.PORT || 5000);

const replitDomain = process.env.REPLIT_DEV_DOMAIN;
const hmrConfig = replitDomain
  ? {
      protocol: "wss",
      host: replitDomain,
      clientPort: 443,
    }
  : host === "localhost"
  ? {
      protocol: "ws",
      host: "localhost",
    }
  : {
      protocol: "wss",
      host,
      clientPort: 443,
    };

export default defineConfig({
  plugins: [reactRouter(), tsconfigPaths({ ignoreConfigErrors: true })],
  server: {
    host: "0.0.0.0",
    port,
    strictPort: true,
    allowedHosts: true,
    cors: {
      preflightContinue: true,
    },
    hmr: hmrConfig,
  },
  build: {
    assetsInlineLimit: 0,
  },
  optimizeDeps: {
    include: ["@shopify/app-bridge-react"],
  },
});
