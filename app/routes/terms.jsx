export default function TermsPage() {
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
            <span style={{ fontWeight: 700, fontSize: "16px", color: "#202223" }}>MaddOptions</span>
          </div>
          <h1 style={{ margin: 0, fontSize: "26px", fontWeight: 700, color: "#202223" }}>Terms of Service</h1>
          <p style={{ margin: "6px 0 0", fontSize: "13px", color: "#6d7175" }}>
            Last updated: April 2026
          </p>
        </div>

        <div style={{ background: "#fff", border: "1px solid #e1e3e5", borderRadius: "12px", padding: "32px" }}>
          {section("1. Acceptance of Terms", (
            <p style={{ margin: 0 }}>
              By installing or using MaddOptions (the "App"), you ("Merchant") agree to be bound by these Terms of
              Service ("Terms"). If you do not agree to these Terms, do not install or use the App. These Terms apply
              to all users of the App, including merchants and their authorized staff accounts.
            </p>
          ))}

          {section("2. Description of Service", (
            <>
              <p style={{ marginTop: 0 }}>
                MaddOptions is a Shopify embedded application that allows merchants to create custom product option
                sets for their Shopify storefront. Features include:
              </p>
              <ul style={{ margin: "8px 0", paddingLeft: "20px" }}>
                <li>Custom option fields (text, color swatches, image selectors, dropdowns, file uploads, and more)</li>
                <li>Price adjustments per option choice</li>
                <li>Conditional logic to show or hide fields</li>
                <li>Product and collection assignment</li>
                <li>Multi-language translations</li>
                <li>Sales reporting and revenue analytics</li>
              </ul>
              <p style={{ marginBottom: 0 }}>
                The App operates as a Theme App Extension within your Shopify store and requires an active Shopify
                subscription.
              </p>
            </>
          ))}

          {section("3. Subscription Plans & Billing", (
            <>
              <p style={{ marginTop: 0 }}>
                MaddOptions offers the following subscription tiers, billed through Shopify's Billing API:
              </p>
              <ul style={{ margin: "8px 0", paddingLeft: "20px" }}>
                <li><strong>Free</strong> — $0/month. Includes up to 2 option sets, 5 product assignments, and core field types.</li>
                <li><strong>Pro</strong> — $9.99/month or $107.89/year. Unlimited option sets, all field types, conditional logic, price add-ons, import/export, and up to 10 templates.</li>
                <li><strong>Unlimited</strong> — $19.99/month or $215.89/year. Everything in Pro plus multi-language translations, 20+ templates, revenue reporting, and advanced features.</li>
              </ul>
              <p style={{ marginBottom: 0 }}>
                All charges are processed by Shopify and subject to Shopify's billing terms. Subscriptions
                automatically renew unless cancelled. You may cancel at any time through your Shopify admin. No
                refunds are provided for partial billing periods except where required by law.
              </p>
            </>
          ))}

          {section("4. Free Trial", (
            <p style={{ margin: 0 }}>
              New merchants may be eligible for a free trial period at paid plan tiers. The trial period and
              eligibility are determined at the time of installation. After the trial ends, your plan will
              automatically convert to a paid subscription unless you downgrade or cancel.
            </p>
          ))}

          {section("5. Acceptable Use", (
            <>
              <p style={{ marginTop: 0 }}>You agree not to use MaddOptions to:</p>
              <ul style={{ margin: "8px 0", paddingLeft: "20px" }}>
                <li>Violate any applicable law or Shopify's Platform Terms of Service</li>
                <li>Collect or store sensitive personal data (such as payment card information) through option fields</li>
                <li>Transmit malicious code, spam, or harmful content via option fields</li>
                <li>Attempt to reverse-engineer, decompile, or extract the App's source code</li>
                <li>Resell or sublicense access to the App without our written consent</li>
              </ul>
            </>
          ))}

          {section("6. Data & Privacy", (
            <p style={{ margin: 0 }}>
              Your use of MaddOptions is also governed by our{" "}
              <a href="/privacy" style={{ color: "#2c6ecb", textDecoration: "none" }}>Privacy Policy</a>,
              which is incorporated into these Terms by reference. We store only the data necessary to operate the
              App (option set configurations, shop credentials, and app settings). We do not sell, share, or use
              your data for advertising purposes.
            </p>
          ))}

          {section("7. Intellectual Property", (
            <p style={{ margin: 0 }}>
              MaddOptions and all related software, design, trademarks, and content are the exclusive property of
              MaddOptions and its licensors. These Terms do not grant you any rights to our intellectual property
              beyond the limited license to use the App as described herein. Option set configurations you create
              within the App remain your property.
            </p>
          ))}

          {section("8. Availability & Uptime", (
            <p style={{ margin: 0 }}>
              We strive to maintain high availability but do not guarantee uninterrupted service. The App may be
              temporarily unavailable due to maintenance, updates, or circumstances beyond our control. We are not
              liable for any losses arising from service interruptions.
            </p>
          ))}

          {section("9. Disclaimer of Warranties", (
            <p style={{ margin: 0 }}>
              THE APP IS PROVIDED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTIES OF ANY KIND, EXPRESS OR IMPLIED,
              INCLUDING BUT NOT LIMITED TO WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, OR
              NON-INFRINGEMENT. WE DO NOT WARRANT THAT THE APP WILL BE ERROR-FREE OR THAT ANY DEFECTS WILL BE
              CORRECTED.
            </p>
          ))}

          {section("10. Limitation of Liability", (
            <p style={{ margin: 0 }}>
              TO THE MAXIMUM EXTENT PERMITTED BY LAW, MADDOPTIONS AND ITS OPERATORS SHALL NOT BE LIABLE FOR ANY
              INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR ANY LOSS OF PROFITS OR
              REVENUES, WHETHER INCURRED DIRECTLY OR INDIRECTLY. OUR TOTAL LIABILITY FOR ANY CLAIM ARISING FROM
              YOUR USE OF THE APP SHALL NOT EXCEED THE AMOUNT YOU PAID TO US IN THE THREE MONTHS PRECEDING THE
              CLAIM.
            </p>
          ))}

          {section("11. Indemnification", (
            <p style={{ margin: 0 }}>
              You agree to indemnify, defend, and hold harmless MaddOptions and its operators from and against any
              claims, liabilities, damages, losses, and expenses arising out of or in connection with your use of
              the App, your violation of these Terms, or your violation of any rights of a third party.
            </p>
          ))}

          {section("12. Modifications to the App or Terms", (
            <p style={{ margin: 0 }}>
              We reserve the right to modify, suspend, or discontinue the App or any part of it at any time with
              reasonable notice. We may update these Terms from time to time. Continued use of the App after
              changes are posted constitutes acceptance of the revised Terms. We will notify merchants of material
              changes via the App or email where feasible.
            </p>
          ))}

          {section("13. Termination", (
            <p style={{ margin: 0 }}>
              Either party may terminate this agreement at any time. You may terminate by uninstalling the App from
              your Shopify admin. We may suspend or terminate your access if you violate these Terms. Upon
              termination, your data will be deleted in accordance with our Privacy Policy.
            </p>
          ))}

          {section("14. Governing Law", (
            <p style={{ margin: 0 }}>
              These Terms shall be governed by and construed in accordance with the laws of the United States,
              without regard to its conflict of law provisions. Any disputes arising under these Terms shall be
              resolved through binding arbitration or in the applicable courts of competent jurisdiction.
            </p>
          ))}

          {section("15. Contact", (
            <p style={{ margin: 0 }}>
              If you have questions about these Terms, please contact us at:
              <br />
              <strong>support@maddoptions.com</strong>
              <br />
              <a href="https://www.maddoptions.com" style={{ color: "#2c6ecb", textDecoration: "none" }}>
                www.maddoptions.com
              </a>
            </p>
          ))}
        </div>

        <p style={{ textAlign: "center", fontSize: "12px", color: "#8c9196", marginTop: "24px" }}>
          © {new Date().getFullYear()} MaddOptions. All rights reserved.
        </p>
      </div>
    </div>
  );
}
