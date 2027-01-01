import { useEffect } from "react";
import { Outlet, useLoaderData, useRouteError, useLocation, Link } from "react-router";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { AppProvider as PolarisProvider } from "@shopify/polaris";
import enPolaris from "@shopify/polaris/locales/en.json";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { isDevMode } from "../auth.server";
import polarisStyles from "@shopify/polaris/build/esm/styles.css?url";
import { installEmbeddedLinkParams } from "../utils/embedded";

export function links() {
  return [{ rel: "stylesheet", href: polarisStyles }];
}

export async function loader({ request }) {
  if (isDevMode(request)) {
    return { apiKey: process.env.SHOPIFY_API_KEY || "", devMode: true };
  }
  await authenticate.admin(request);
  return { apiKey: process.env.SHOPIFY_API_KEY || "", devMode: false };
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers = (headersArgs) => boundary.headers(headersArgs);

function Ico({ d, d2, poly, pts, circle, cx, cy, r, size = 16, ...rest }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round" };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ flexShrink: 0 }} {...p} {...rest}>
      {d && <path d={d} />}
      {d2 && <path d={d2} />}
      {poly && <polygon points={poly} />}
      {pts && <polyline points={pts} />}
      {circle && <circle cx={cx} cy={cy} r={r} />}
    </svg>
  );
}

const ICONS = {
  home: <Ico d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" d2="M9 22V12h6v10" />,
  layers: <Ico poly="12 2 2 7 12 12 22 7 12 2" pts="2 17 12 22 22 17" d="M2 12l10 5 10-5" />,
  link: <Ico d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" d2="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />,
  template: <Ico d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" d2="M14 2v6h6M16 13H8M16 17H8M10 9H8" />,
  sliders: <Ico d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />,
  zap: <Ico d="M13 2L3 14h9l-1 8 10-12h-9l1-8" />,
  settings: <Ico d="M12 15a3 3 0 100-6 3 3 0 000 6z" d2="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />,
  globe: <Ico circle d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" cx="12" cy="12" r="10" d2="M2 12h20M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z" />,
  card: <Ico d="M21 4H3a2 2 0 00-2 2v12a2 2 0 002 2h18a2 2 0 002-2V6a2 2 0 00-2-2z" d2="M1 10h22" />,
  chevron: <Ico d="M9 18l6-6-6-6" />,
};

const NAV_GROUPS = [
  {
    label: "Get Started",
    items: [
      { href: "/app", label: "Dashboard", exact: true, icon: "home" },
      { href: "/app/setup", label: "Setup Guide", icon: "zap" },
      { href: "/app/migrate", label: "Migration Guide", icon: "link" },
    ],
  },
  {
    label: "Manage",
    items: [
      { href: "/app/option-sets", label: "Option Sets", icon: "layers" },
      { href: "/app/assignments", label: "Assignments", icon: "link" },
      { href: "/app/report", label: "Sales Report", icon: "card" },
    ],
  },
  {
    label: "Design",
    items: [
      { href: "/app/templates", label: "Templates", icon: "template" },
      { href: "/app/size-charts", label: "Size Charts", icon: "sliders" },
      { href: "/app/cart-edit", label: "Edit in Cart", icon: "link" },
      { href: "/app/packing-slip", label: "Packing Slip / Email", icon: "template" },
      { href: "/app/variant-options", label: "Variant Options", icon: "sliders" },
      { href: "/app/advanced-features", label: "Advanced Features", icon: "sliders" },
      { href: "/app/import-export", label: "Import & Export", icon: "link" },
    ],
  },
  {
    label: "Configure",
    items: [
      { href: "/app/settings", label: "Settings", icon: "settings" },
      { href: "/app/translations", label: "Translations", icon: "globe" },
      { href: "/app/pricing", label: "Pricing & Plan", icon: "card" },
      { href: "/app/privacy", label: "Privacy Policy", icon: "globe" },
    ],
  },
];

function SidebarLink({ href, label, icon, active, search }) {
  return (
    <Link
      to={{ pathname: href, search }}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "10px",
        padding: "8px 12px",
        borderRadius: "8px",
        color: active ? "#2c6ecb" : "#4a4a4a",
        background: active ? "#f0f5ff" : "transparent",
        textDecoration: "none",
        fontSize: "13.5px",
        fontWeight: active ? 600 : 400,
        borderLeft: active ? "3px solid #2c6ecb" : "3px solid transparent",
        transition: "all 0.12s",
        marginLeft: "-3px",
      }}
    >
      <span style={{ color: active ? "#2c6ecb" : "#8c9196", display: "flex" }}>
        {ICONS[icon]}
      </span>
      {label}
    </Link>
  );
}

function DevSidebar({ pathname, search }) {
  return (
    <>
      <style>{`
        .mo-sidebar-link:hover { background: #f6f6f7 !important; color: #202223 !important; }
        .mo-sidebar-link:hover span { color: #6d7175 !important; }
        .mo-sidebar-link.active:hover { background: #e8f0fd !important; }
        .mo-nav-group { margin-bottom: 6px; }
      `}</style>

      <div
        style={{
          width: "240px",
          background: "#ffffff",
          borderRight: "1px solid #e1e3e5",
          flexShrink: 0,
          display: "flex",
          flexDirection: "column",
          position: "fixed",
          top: 0,
          left: 0,
          bottom: 0,
          overflowY: "auto",
          zIndex: 100,
        }}
      >
        {/* Logo */}
        <div
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid #e1e3e5",
            display: "flex",
            alignItems: "center",
            gap: "10px",
          }}
        >
          <div
            style={{
              width: "34px",
              height: "34px",
              borderRadius: "8px",
              background: "linear-gradient(135deg, #5c6ac4 0%, #007ace 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#fff",
              fontWeight: 900,
              fontSize: "15px",
              flexShrink: 0,
            }}
          >
            M
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: "14px", color: "#202223", lineHeight: 1.2 }}>
              MaddOptions
            </div>
            <div style={{ fontSize: "11px", color: "#6d7175", lineHeight: 1.3, marginTop: "1px" }}>
              Custom Product Options
            </div>
          </div>
        </div>

        {/* Dev Badge */}
        <div style={{ padding: "8px 20px 0" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              padding: "4px 8px",
              borderRadius: "4px",
              background: "#fff3cd",
              border: "1px solid #f0c040",
              color: "#856404",
              fontSize: "11px",
              fontWeight: 600,
            }}
          >
            <span style={{ fontSize: "9px" }}>●</span>
            Dev Preview Mode
          </div>
        </div>

        {/* Navigation */}
        <nav style={{ flex: 1, padding: "12px 16px", display: "flex", flexDirection: "column", gap: "4px" }}>
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="mo-nav-group">
              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 600,
                  color: "#8c9196",
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  padding: "8px 12px 4px",
                }}
              >
                {group.label}
              </div>
              {group.items.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
                return (
                  <SidebarLink
                    key={item.href}
                    href={item.href}
                    label={item.label}
                    icon={item.icon}
                    active={active}
                    search={search}
                  />
                );
              })}
            </div>
          ))}
        </nav>

        {/* Footer */}
        <div
          style={{
            padding: "12px 20px",
            borderTop: "1px solid #e1e3e5",
            fontSize: "12px",
            color: "#8c9196",
            lineHeight: 1.5,
          }}
        >
          <div style={{ fontWeight: 600, color: "#6d7175", marginBottom: "2px" }}>
            Not connected to Shopify
          </div>
          <div>
            Install this app from the{" "}
            <a href="https://partners.shopify.com" target="_blank" rel="noreferrer" style={{ color: "#2c6ecb", textDecoration: "none" }}>
              Partner Dashboard
            </a>{" "}
            to go live.
          </div>
        </div>
      </div>
    </>
  );
}

function DevLayout() {
  const { pathname, search } = useLocation();
  return (
    <PolarisProvider i18n={enPolaris}>
      <div
        style={{
          display: "flex",
          minHeight: "100vh",
          background: "#f1f2f4",
          fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        }}
      >
        <DevSidebar pathname={pathname} search={search} />
        <div
          style={{
            marginLeft: "240px",
            flex: 1,
            minHeight: "100vh",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div style={{ flex: 1, padding: "0 0 40px" }}>
            <Outlet />
          </div>
        </div>
      </div>
    </PolarisProvider>
  );
}

export default function AppLayout() {
  const { apiKey, devMode } = useLoaderData();

  useEffect(() => {
    installEmbeddedLinkParams();
  }, []);

  if (devMode) {
    return <DevLayout />;
  }

  return (
    <AppProvider embedded apiKey={apiKey}>
      <PolarisProvider i18n={enPolaris}>
        <ui-nav-menu>
          <a href="/app" rel="home">Dashboard</a>
          <a href="/app/setup">Setup Guide</a>
          <a href="/app/migrate">Migration Guide</a>
          <a href="/app/option-sets">Option Sets</a>
          <a href="/app/assignments">Assignments</a>
          <a href="/app/report">Sales Report</a>
          <a href="/app/templates">Templates</a>
          <a href="/app/import-export">Import & Export</a>
          <a href="/app/settings">Settings</a>
          <a href="/app/pricing">Pricing</a>
          <a href="/app/translations">Translations</a>
          <a href="/app/variant-options">Variant Options</a>
          <a href="/app/size-charts">Size Charts</a>
          <a href="/app/cart-edit">Edit in Cart</a>
          <a href="/app/packing-slip">Packing Slip</a>
          <a href="/app/advanced-features">Advanced Features</a>
          <a href="/app/privacy">Privacy Policy</a>
        </ui-nav-menu>
        <Outlet />
      </PolarisProvider>
    </AppProvider>
  );
}
