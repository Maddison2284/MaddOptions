export default function PrivacyPage() {
  const section = (title, children) => (
    <div style={{ marginBottom: "28px" }}>
      <h2 style={{ fontSize: "18px", fontWeight: 700, color: "#202223", marginBottom: "10px", marginTop: 0 }}>
        {title}
      </h2>
      <div style={{ fontSize: "14px", color: "#4b5563", lineHeight: 1.75 }}>{children}</div>
    </div>
  );

  return (
    <div
      style={{
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        background: "#f1f2f4",
        minHeight: "100vh",
        padding: "40px 24px",
      }}
    >
      <div style={{ maxWidth: "760px", margin: "0 auto" }}>
        <div style={{ marginBottom: "28px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "20px" }}>
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "10px",
                background: "linear-gradient(135deg, #5c6ac4 0%, #007ace 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#fff",
                fontWeight: 900,
                fontSize: "18px",
                flexShrink: 0,
              }}
            >
              M
            </div>
            <a href="/" style={{ fontWeight: 700, fontSize: "16px", color: "#202223", textDecoration: "none" }}>MaddOptions</a>
          </div>
          <h1 style={{ margin: 0, fontSize: "26px", fontWeight: 700, color: "#202223" }}>Privacy Policy</h1>
          <p style={{ margin: "6px 0 0", fontSize: "13px", color: "#6d7175" }}>
            Last updated: April 2026
          </p>
        </div>

        <div style={{ background: "#fff", border: "1px solid #e1e3e5", borderRadius: "12px", padding: "32px" }}>
          {section("Overview", (
            <p style={{ margin: 0 }}>
              MaddOptions ("we", "our", or "the app") is a Shopify embedded app that lets merchants create custom
              product option sets for their storefront. This policy explains what data we collect, how we use it,
              and how we keep it safe.
            </p>
          ))}

          {section("Data We Collect", (
            <>
              <p style={{ marginTop: 0 }}>When a merchant installs MaddOptions, we collect and store:</p>
              <ul style={{ margin: "8px 0", paddingLeft: "20px" }}>
                <li><strong>Shop domain and access token</strong> — to authenticate API requests to Shopify on your behalf.</li>
                <li><strong>Option sets, fields, and assignments</strong> — the custom options you create inside the app, stored in our database so they persist across sessions.</li>
                <li><strong>App settings</strong> — your theme customizations, translation entries, and plan preference.</li>
              </ul>
              <p style={{ marginBottom: 0 }}>
                We do <strong>not</strong> store customer personal information. Customer selections on the storefront are
                passed directly to Shopify as order line item attributes and are not retained by MaddOptions.
              </p>
            </>
          ))}

          {section("How We Use Your Data", (
            <ul style={{ margin: 0, paddingLeft: "20px" }}>
              <li>Displaying your option sets on product pages via the storefront extension.</li>
              <li>Storing and restoring your builder configuration between sessions.</li>
              <li>Generating the sales report by reading your Shopify order data (read-only, never stored).</li>
              <li>Authenticating your session securely using Shopify OAuth.</li>
            </ul>
          ))}

          {section("Data Storage & Security", (
            <p style={{ margin: 0 }}>
              All data is stored in a PostgreSQL database hosted on Replit and protected by environment-level access
              controls. Access tokens are encrypted in transit via TLS. We never share your data with third parties
              and do not sell merchant or customer information.
            </p>
          ))}

          {section("Third-Party Services", (
            <p style={{ margin: 0 }}>
              MaddOptions integrates exclusively with Shopify's APIs. We do not use external analytics, advertising,
              or tracking services. Shopify's own privacy policy governs data processed through their platform.
            </p>
          ))}

          {section("GDPR & Merchant Data Requests", (
            <>
              <p style={{ marginTop: 0 }}>
                We support Shopify's mandatory GDPR webhooks:
              </p>
              <ul style={{ margin: "8px 0", paddingLeft: "20px" }}>
                <li><strong>Customer data request</strong> — We acknowledge receipt and confirm that MaddOptions does not store personal customer data.</li>
                <li><strong>Customer redact</strong> — We acknowledge receipt. No customer PII is stored by MaddOptions.</li>
                <li><strong>Shop redact</strong> — When a shop uninstalls MaddOptions and requests data deletion, we permanently delete all option sets, assignments, sessions, and settings associated with that shop.</li>
              </ul>
            </>
          ))}

          {section("Data Retention & Deletion", (
            <p style={{ margin: 0 }}>
              Your app data (option sets, settings, etc.) is retained as long as your store has MaddOptions installed.
              When you uninstall the app, your session is deleted immediately. You may also request full data deletion
              at any time by contacting us at the address below, or by uninstalling the app.
            </p>
          ))}

          {section("Contact Us", (
            <p style={{ margin: 0 }}>
              If you have questions about this policy or wish to request data deletion, please contact us at:
              <br />
              <strong>support@maddoptions.com</strong>
            </p>
          ))}
        </div>

        <p style={{ textAlign: "center", fontSize: "12px", color: "#8c9196", marginTop: "24px" }}>
          © {new Date().getFullYear()} MaddOptions. All rights reserved. ·{" "}
          <a href="/terms" style={{ color: "#6d7175", textDecoration: "none" }}>Terms of Service</a>
        </p>
      </div>
    </div>
  );
}
