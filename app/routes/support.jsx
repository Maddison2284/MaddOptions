export default function SupportPage() {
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
            <a href="/" style={{ fontWeight: 700, fontSize: "16px", color: "#202223", textDecoration: "none" }}>
              MaddOptions
            </a>
          </div>
          <h1 style={{ margin: 0, fontSize: "26px", fontWeight: 700, color: "#202223" }}>Support</h1>
          <p style={{ margin: "6px 0 0", fontSize: "13px", color: "#6d7175" }}>
            Help with setup, option sets, and your MaddOptions installation
          </p>
        </div>

        <div style={{ background: "#fff", border: "1px solid #e1e3e5", borderRadius: "12px", padding: "32px" }}>
          {section("Contact Support", (
            <>
              <p style={{ marginTop: 0 }}>
                Need help setting up MaddOptions or have a question about your store? Email our support team at{" "}
                <a href="mailto:support@maddoptions.com" style={{ color: "#007ace", fontWeight: 600, textDecoration: "none" }}>
                  support@maddoptions.com
                </a>
                .
              </p>
              <p style={{ marginBottom: 0 }}>
                <strong>Expected response time:</strong> We reply within 1–2 business days (Monday–Friday, Pacific Time).
                Including your <code>.myshopify.com</code> store domain and a screenshot or product URL helps us resolve
                issues faster.
              </p>
            </>
          ))}

          {section("How do I add the MaddOptions block to my theme?", (
            <ol style={{ margin: 0, paddingLeft: "20px" }}>
              <li>In your Shopify admin, go to <strong>Online Store → Themes</strong> and click <strong>Customize</strong> on your active theme.</li>
              <li>Switch to a <strong>Product</strong> template (for example, <em>Default product</em>).</li>
              <li>In the <strong>Product information</strong> section, click <strong>Add block</strong>, choose the <strong>Apps</strong> tab, and select <strong>MaddOptions</strong>.</li>
              <li>Drag the block above your Add to Cart button and click <strong>Save</strong>. No theme code editing is required.</li>
            </ol>
          ))}

          {section("How do I create and assign option sets?", (
            <ol style={{ margin: 0, paddingLeft: "20px" }}>
              <li>Open <strong>MaddOptions</strong> from your Shopify admin and go to <strong>Option Sets</strong>.</li>
              <li>Create a new option set (or start from a template) and add your fields—such as text inputs, dropdowns, color or image swatches, checkboxes, or file uploads.</li>
              <li>Open <strong>Assignments</strong> (or the assignment panel inside the option set) to attach it to specific products or entire collections.</li>
              <li>Visit an assigned product page on your storefront to confirm your options appear and pass through to cart and order details.</li>
            </ol>
          ))}

          {section("How do I uninstall MaddOptions?", (
            <>
              <p style={{ marginTop: 0 }}>
                Because MaddOptions uses a Shopify Theme App Extension, it never modifies your theme code.
              </p>
              <ol style={{ margin: "8px 0 0", paddingLeft: "20px" }}>
                <li>(Optional) Open <strong>Online Store → Themes → Customize</strong>, remove the <strong>MaddOptions</strong> block from your product template, and click <strong>Save</strong>.</li>
                <li>In your Shopify admin, go to <strong>Settings → Apps and sales channels</strong>, find <strong>MaddOptions</strong>, and click <strong>Uninstall</strong>.</li>
              </ol>
              <p style={{ marginBottom: 0, marginTop: "10px" }}>
                Your active session is removed immediately on uninstall, and all stored option sets, assignments, and
                settings for your shop are permanently deleted when Shopify sends the mandatory shop-redaction request.
              </p>
            </>
          ))}
        </div>

        <p style={{ textAlign: "center", fontSize: "12px", color: "#8c9196", marginTop: "24px" }}>
          © {new Date().getFullYear()} MaddOptions. All rights reserved. ·{" "}
          <a href="/privacy" style={{ color: "#6d7175", textDecoration: "none" }}>Privacy Policy</a> ·{" "}
          <a href="/terms" style={{ color: "#6d7175", textDecoration: "none" }}>Terms of Service</a>
        </p>
      </div>
    </div>
  );
}
