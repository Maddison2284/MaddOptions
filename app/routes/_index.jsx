import { useEffect, useState } from "react";

export async function loader({ request }) {
  const url = new URL(request.url);
  if (url.searchParams.get("shop")) {
    return new Response(null, {
      status: 302,
      headers: { Location: `/app${url.search}` },
    });
  }
  return null;
}

const INSTALL_URL = "https://apps.shopify.com/maddoptions";

const FEATURES = [
  {
    icon: "🎨",
    title: "15+ Field Types",
    desc: "Text, dropdowns, color swatches, image pickers, file uploads, date pickers, toggles, and more — all without writing code.",
  },
  {
    icon: "⚡",
    title: "Conditional Logic",
    desc: "Show or hide fields based on what customers select. Build smart, adaptive forms that respond in real time.",
  },
  {
    icon: "💰",
    title: "Price Add-ons",
    desc: "Charge extra for specific options — engraving, gift wrapping, premium materials. Revenue tracked automatically.",
  },
  {
    icon: "📐",
    title: "Size Charts",
    desc: "Attach custom size charts to any product or collection. Pop up automatically — no theme code needed.",
  },
  {
    icon: "🌍",
    title: "Multi-Language",
    desc: "Translate every label, placeholder, and helper text into any language your store supports.",
  },
  {
    icon: "📦",
    title: "Templates",
    desc: "Start fast with 20+ ready-made option sets — apparel sizing, personalization, bundles, and more.",
  },
  {
    icon: "🔗",
    title: "Collection Assignment",
    desc: "Assign one option set to an entire collection. New products added later are covered automatically.",
  },
  {
    icon: "📊",
    title: "Revenue Report",
    desc: "See exactly how much revenue your priced add-ons generate. Filter by date range with one click.",
  },
];

const STEPS = [
  {
    n: "1",
    title: "Install MaddOptions",
    desc: "Add the app to your Shopify store in one click. No theme editing or developer required.",
  },
  {
    n: "2",
    title: "Build your option set",
    desc: "Use the drag-and-drop builder to add fields, set prices, and configure conditional logic.",
  },
  {
    n: "3",
    title: "Assign to products",
    desc: "Attach your option set to individual products or whole collections. It appears on your storefront instantly.",
  },
];

const TESTIMONIALS = [
  {
    quote: "We sell custom jewelry and used to manage options through product variants. MaddOptions replaced that entire workflow — customers love picking their engraving and metal type right on the page.",
    name: "Sarah K.",
    store: "Fine Jewelry Studio",
    stars: 5,
  },
  {
    quote: "The conditional logic alone is worth it. We have a hoodie builder where the print options only appear after the customer picks a style. Conversions went up noticeably.",
    name: "James R.",
    store: "Streetwear Brand",
    stars: 5,
  },
  {
    quote: "Size charts used to be a whole project to set up. Now I assign one chart to the whole apparel collection and it works everywhere. Setup took 10 minutes.",
    name: "Priya M.",
    store: "Sustainable Fashion Co.",
    stars: 5,
  },
];

const FAQS = [
  {
    q: "Does MaddOptions require theme editing?",
    a: "No. MaddOptions uses Shopify's native theme app extension system. It works with any Online Store 2.0 theme and requires zero code changes.",
  },
  {
    q: "Will it slow down my store?",
    a: "No. The extension only loads on product pages and is optimized for performance. It has no impact on your homepage, collection pages, or checkout speed.",
  },
  {
    q: "What happens to customer selections at checkout?",
    a: "Selections are saved as Shopify line item attributes and appear on your orders, packing slips, and order confirmation emails — exactly where you need them.",
  },
  {
    q: "Can I try it before paying?",
    a: "Yes — all paid plans include a 7-day free trial. The Free plan is also available with no time limit.",
  },
  {
    q: "Does the Early Bird price last forever?",
    a: "Yes. The first 100 merchants who subscribe to Unlimited lock in $9.99/mo permanently. That price never increases as long as you stay subscribed.",
  },
  {
    q: "Does it work with Shopify's native product options?",
    a: "Yes. MaddOptions displays alongside your existing Shopify variants, not instead of them. Your variant logic stays intact.",
  },
];

function Stars({ n }) {
  return (
    <div style={{ color: "#f59e0b", fontSize: "15px", marginBottom: "10px" }}>
      {"★".repeat(n)}
    </div>
  );
}

const PREVIEW_TABS = [
  { label: "Dashboard", img: "/ss-dashboard.jpg", caption: "At-a-glance stats, recent option sets, and quick actions all in one place." },
  { label: "Option Builder", img: "/ss-option-sets.jpg", caption: "Build option fields visually with a live storefront preview as you go." },
  { label: "Templates", img: "/ss-templates.jpg", caption: "21 pre-built option sets — click to use and customise in seconds." },
  { label: "Pricing", img: "/ss-pricing.jpg", caption: "Free, Pro, and Unlimited plans — all with a 7-day free trial." },
];

function ScreenshotGallery() {
  const [active, setActive] = useState(0);
  const tab = PREVIEW_TABS[active];

  return (
    <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
      <div style={{ textAlign: "center", marginBottom: "36px" }}>
        <div style={{ display: "inline-block", background: "#f0fdf9", color: "#008060", fontSize: "12px", fontWeight: 700, padding: "4px 14px", borderRadius: "20px", marginBottom: "16px", textTransform: "uppercase", letterSpacing: "0.08em" }}>App preview</div>
        <h2 style={{ fontSize: "38px", fontWeight: 900, color: "#111827", letterSpacing: "-0.02em", marginBottom: "12px" }}>See the app for yourself</h2>
        <p style={{ fontSize: "17px", color: "#6b7280", maxWidth: "480px", margin: "0 auto", lineHeight: 1.7 }}>
          A clean, intuitive interface built entirely with Shopify Polaris — no learning curve.
        </p>
      </div>

      {/* Tab bar */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", justifyContent: "center", marginBottom: "20px" }}>
        {PREVIEW_TABS.map((t, i) => (
          <button
            key={t.label}
            type="button"
            onClick={() => setActive(i)}
            style={{
              padding: "8px 18px",
              borderRadius: "8px",
              border: active === i ? "2px solid #008060" : "1px solid #e5e7eb",
              background: active === i ? "#f0fdf9" : "#fff",
              color: active === i ? "#008060" : "#6b7280",
              fontWeight: active === i ? 700 : 500,
              fontSize: "13px",
              cursor: "pointer",
              transition: "all 0.15s",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Browser chrome + screenshot */}
      <div style={{ borderRadius: "16px", overflow: "hidden", boxShadow: "0 24px 80px rgba(0,0,0,0.16), 0 4px 16px rgba(0,0,0,0.08)", border: "1px solid #e5e7eb" }}>
        {/* Chrome top bar */}
        <div style={{ background: "#f3f4f6", borderBottom: "1px solid #e5e7eb", padding: "10px 16px", display: "flex", alignItems: "center", gap: "12px" }}>
          <div style={{ display: "flex", gap: "6px" }}>
            <div style={{ width: "12px", height: "12px", borderRadius: "50%", background: "#fc5c57" }} />
            <div style={{ width: "12px", height: "12px", borderRadius: "50%", background: "#fdbc2c" }} />
            <div style={{ width: "12px", height: "12px", borderRadius: "50%", background: "#33c748" }} />
          </div>
          <div style={{ flex: 1, background: "#fff", borderRadius: "6px", border: "1px solid #e5e7eb", padding: "5px 12px", fontSize: "12px", color: "#9ca3af", fontFamily: "monospace" }}>
            admin.shopify.com · MaddOptions
          </div>
          <a
            href={INSTALL_URL}
            style={{ fontSize: "12px", color: "#008060", background: "#f0fdf9", border: "1px solid #008060", borderRadius: "6px", padding: "4px 10px", whiteSpace: "nowrap", textDecoration: "none", fontWeight: 600 }}
          >
            Install free →
          </a>
        </div>
        {/* Screenshot */}
        <img
          key={tab.img}
          src={tab.img}
          alt={`MaddOptions — ${tab.label}`}
          style={{ width: "100%", display: "block", maxHeight: "620px", objectFit: "cover", objectPosition: "top" }}
        />
      </div>

      {/* Caption */}
      <p style={{ textAlign: "center", marginTop: "16px", fontSize: "15px", color: "#6b7280", lineHeight: 1.6 }}>
        {tab.caption}
      </p>
    </div>
  );
}

export default function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  // <ScrollRestoration /> resets scroll to the top on in-page hash navigations
  // after the first one, so re-scroll to the target section after each hash change.
  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash;
      if (!hash || hash.length < 2) return;
      window.setTimeout(() => {
        if (window.location.hash !== hash) return;
        let target = null;
        try {
          target = document.getElementById(decodeURIComponent(hash.slice(1)));
        } catch {
          target = document.getElementById(hash.slice(1));
        }
        if (target) target.scrollIntoView();
      }, 60);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
  return (
    <div style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif", color: "#111827", overflowX: "hidden" }}>

      <style>{`
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        html { scroll-behavior: smooth; }
        a { text-decoration: none; }
        .mo-btn-primary {
          display: inline-flex; align-items: center; gap: 8px;
          background: #008060; color: #fff;
          padding: 14px 28px; border-radius: 10px;
          font-weight: 700; font-size: 16px;
          border: none; cursor: pointer;
          transition: background 0.15s, transform 0.1s, box-shadow 0.15s;
          box-shadow: 0 4px 14px rgba(0,128,96,0.35);
          text-decoration: none;
        }
        .mo-btn-primary:hover { background: #006e52; transform: translateY(-1px); box-shadow: 0 6px 20px rgba(0,128,96,0.4); }
        .mo-btn-secondary {
          display: inline-flex; align-items: center; gap: 8px;
          background: transparent; color: #008060;
          padding: 13px 26px; border-radius: 10px;
          font-weight: 700; font-size: 15px;
          border: 2px solid #008060; cursor: pointer;
          transition: background 0.15s;
          text-decoration: none;
        }
        .mo-btn-secondary:hover { background: #f0fdf9; }
        .mo-feature-card:hover { transform: translateY(-3px); box-shadow: 0 12px 32px rgba(0,0,0,0.1); }
        .mo-faq-item summary { list-style: none; }
        .mo-faq-item summary::-webkit-details-marker { display: none; }
        @media (max-width: 768px) {
          .mo-hero-grid { flex-direction: column !important; }
          .mo-features-grid { grid-template-columns: 1fr 1fr !important; }
          .mo-steps-grid { flex-direction: column !important; }
          .mo-pricing-grid { grid-template-columns: 1fr !important; }
          .mo-testimonials-grid { grid-template-columns: 1fr !important; }
          .mo-nav-links { display: none !important; }
          .mo-hero-text h1 { font-size: 36px !important; }
        }
        .mo-nav-toggle { display: none; }
        .mo-mobile-menu { display: none; }
        @media (max-width: 768px) {
          .mo-nav { padding: 0 16px !important; }
          .mo-nav-cta { padding: 9px 12px !important; font-size: 13px !important; white-space: nowrap; }
          .mo-nav-toggle {
            display: inline-flex; align-items: center; justify-content: center;
            width: 40px; height: 40px; margin-left: 8px; padding: 0; flex-shrink: 0;
            background: #fff; border: 1px solid #e5e7eb; border-radius: 8px;
            color: #111827; cursor: pointer; -webkit-appearance: none; appearance: none;
          }
          .mo-nav-toggle:focus-visible { outline: 2px solid #008060; outline-offset: 2px; }
          .mo-mobile-menu.mo-open {
            display: flex; flex-direction: column;
            position: absolute; left: 0; right: 0; top: 100%;
            background: #fff; border-bottom: 1px solid #e5e7eb;
            box-shadow: 0 12px 24px rgba(0,0,0,0.08); padding: 8px 16px 12px;
          }
          .mo-mobile-menu a { color: #374151; font-size: 16px; font-weight: 500; padding: 12px 4px; border-bottom: 1px solid #f3f4f6; }
          .mo-mobile-menu a:last-child { border-bottom: none; }
        }
        @media (max-width: 480px) {
          .mo-features-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>

      {/* ── NAV ────────────────────────────────────── */}
      <nav className="mo-nav" style={{ position: "sticky", top: 0, zIndex: 100, background: "rgba(255,255,255,0.95)", backdropFilter: "blur(12px)", borderBottom: "1px solid #e5e7eb", padding: "0 40px" }}>
        <div style={{ maxWidth: "1100px", margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", height: "68px" }}>
          <a href="/" style={{ display: "flex", alignItems: "center", gap: "10px", color: "#111827", fontWeight: 800, fontSize: "20px" }}>
            <div style={{ width: "34px", height: "34px", background: "#008060", borderRadius: "8px", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 900, fontSize: "16px" }}>M</div>
            MaddOptions
          </a>
          <div className="mo-nav-links" style={{ display: "flex", alignItems: "center", gap: "32px" }}>
            <a href="#preview" style={{ color: "#4b5563", fontSize: "14px", fontWeight: 500 }}>Preview</a>
            <a href="#features" style={{ color: "#4b5563", fontSize: "14px", fontWeight: 500 }}>Features</a>
            <a href="#how-it-works" style={{ color: "#4b5563", fontSize: "14px", fontWeight: 500 }}>How it works</a>
            <a href="#pricing" style={{ color: "#4b5563", fontSize: "14px", fontWeight: 500 }}>Pricing</a>
            <a href="#faq" style={{ color: "#4b5563", fontSize: "14px", fontWeight: 500 }}>FAQ</a>
          </div>
          <div style={{ display: "flex", alignItems: "center" }}>
            <a href={INSTALL_URL} className="mo-btn-primary mo-nav-cta" style={{ padding: "10px 20px", fontSize: "14px" }}>
              Add to Shopify — Free
            </a>
            <button
              type="button"
              className="mo-nav-toggle"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              aria-controls="mo-mobile-menu"
              onClick={() => setMobileMenuOpen((open) => !open)}
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                {mobileMenuOpen ? (
                  <><line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" /></>
                ) : (
                  <><line x1="4" y1="7" x2="20" y2="7" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="17" x2="20" y2="17" /></>
                )}
              </svg>
            </button>
          </div>
        </div>
        <div id="mo-mobile-menu" className={`mo-mobile-menu${mobileMenuOpen ? " mo-open" : ""}`}>
          {[["#preview", "Preview"], ["#features", "Features"], ["#how-it-works", "How it works"], ["#pricing", "Pricing"], ["#faq", "FAQ"]].map(([href, label]) => (
            <a key={href} href={href} onClick={() => setMobileMenuOpen(false)}>{label}</a>
          ))}
        </div>
      </nav>

      {/* ── HERO ───────────────────────────────────── */}
      <section style={{ background: "linear-gradient(160deg, #f0fdf9 0%, #fff 60%)", padding: "80px 40px 60px" }}>
        <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
          <div className="mo-hero-grid" style={{ display: "flex", alignItems: "center", gap: "60px" }}>
            <div className="mo-hero-text" style={{ flex: "1", minWidth: 0 }}>
              <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: "#d1fae5", color: "#065f46", fontSize: "13px", fontWeight: 700, padding: "5px 14px", borderRadius: "20px", marginBottom: "24px" }}>
                <span>🚀</span> Early Bird — Unlimited plan at $9.99/mo for first 100 merchants
              </div>
              <h1 style={{ fontSize: "52px", fontWeight: 900, lineHeight: 1.1, color: "#111827", marginBottom: "20px", letterSpacing: "-0.02em" }}>
                Custom product options<br />
                <span style={{ color: "#008060" }}>your customers will love</span>
              </h1>
              <p style={{ fontSize: "18px", color: "#6b7280", lineHeight: 1.7, marginBottom: "36px", maxWidth: "520px" }}>
                Add unlimited custom fields to any Shopify product — swatches, file uploads, engraving, size charts, and more. No code, no theme editing, no developer needed.
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "14px", marginBottom: "32px" }}>
                <a href={INSTALL_URL} className="mo-btn-primary">
                  <ShopifyIcon />
                  Install Free on Shopify
                </a>
                <a href="#how-it-works" className="mo-btn-secondary">See how it works →</a>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "20px" }}>
                {["Free plan available", "7-day free trial", "No theme editing", "Cancel anytime"].map(t => (
                  <div key={t} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", color: "#6b7280" }}>
                    <span style={{ color: "#008060", fontWeight: 700 }}>✓</span> {t}
                  </div>
                ))}
              </div>
            </div>

            <div style={{ flex: "1", minWidth: 0, maxWidth: "480px" }}>
              <AppMockup />
            </div>
          </div>
        </div>
      </section>

      {/* ── SOCIAL PROOF BAR ───────────────────────── */}
      <section style={{ background: "#111827", padding: "20px 40px" }}>
        <div style={{ maxWidth: "1100px", margin: "0 auto", display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "40px" }}>
          {[
            { n: "15+", label: "Field types" },
            { n: "7-day", label: "Free trial" },
            { n: "100%", label: "No-code setup" },
            { n: "5★", label: "Shopify rated" },
          ].map(({ n, label }) => (
            <div key={label} style={{ textAlign: "center" }}>
              <div style={{ fontSize: "26px", fontWeight: 900, color: "#34d399" }}>{n}</div>
              <div style={{ fontSize: "12px", color: "#9ca3af", marginTop: "2px", textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ── APP PREVIEW ────────────────────────────── */}
      <section id="preview" style={{ padding: "80px 40px", background: "#f8fafc" }}>
        <ScreenshotGallery />
      </section>

      {/* ── FEATURES ───────────────────────────────── */}
      <section id="features" style={{ padding: "80px 40px", background: "#fff" }}>
        <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "52px" }}>
            <div style={{ display: "inline-block", background: "#f0fdf9", color: "#008060", fontSize: "12px", fontWeight: 700, padding: "4px 14px", borderRadius: "20px", marginBottom: "16px", textTransform: "uppercase", letterSpacing: "0.08em" }}>Everything you need</div>
            <h2 style={{ fontSize: "38px", fontWeight: 900, color: "#111827", letterSpacing: "-0.02em", marginBottom: "14px" }}>Built for serious Shopify merchants</h2>
            <p style={{ fontSize: "17px", color: "#6b7280", maxWidth: "540px", margin: "0 auto", lineHeight: 1.7 }}>
              Every feature you need to sell customizable products — out of the box, with no setup headaches.
            </p>
          </div>
          <div className="mo-features-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "20px" }}>
            {FEATURES.map(f => (
              <div
                key={f.title}
                className="mo-feature-card"
                style={{ background: "#fafafa", border: "1px solid #e5e7eb", borderRadius: "14px", padding: "24px", transition: "transform 0.2s, box-shadow 0.2s" }}
              >
                <div style={{ fontSize: "28px", marginBottom: "12px" }}>{f.icon}</div>
                <div style={{ fontSize: "15px", fontWeight: 700, color: "#111827", marginBottom: "8px" }}>{f.title}</div>
                <div style={{ fontSize: "13px", color: "#6b7280", lineHeight: 1.65 }}>{f.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ───────────────────────────── */}
      <section id="how-it-works" style={{ padding: "80px 40px", background: "linear-gradient(135deg, #f0fdf9 0%, #f8fafc 100%)" }}>
        <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "52px" }}>
            <div style={{ display: "inline-block", background: "#d1fae5", color: "#065f46", fontSize: "12px", fontWeight: 700, padding: "4px 14px", borderRadius: "20px", marginBottom: "16px", textTransform: "uppercase", letterSpacing: "0.08em" }}>Simple setup</div>
            <h2 style={{ fontSize: "38px", fontWeight: 900, color: "#111827", letterSpacing: "-0.02em", marginBottom: "14px" }}>Live in minutes, not days</h2>
            <p style={{ fontSize: "17px", color: "#6b7280", maxWidth: "480px", margin: "0 auto", lineHeight: 1.7 }}>
              No developers, no theme files, no risk. Just install, build, and go.
            </p>
          </div>
          <div className="mo-steps-grid" style={{ display: "flex", gap: "32px", alignItems: "flex-start" }}>
            {STEPS.map((step, i) => (
              <div key={step.n} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", position: "relative" }}>
                {i < STEPS.length - 1 && (
                  <div style={{ position: "absolute", top: "28px", left: "calc(50% + 36px)", right: "calc(-50% + 36px)", height: "2px", background: "linear-gradient(90deg, #008060, #34d399)", borderRadius: "2px" }} />
                )}
                <div style={{ width: "56px", height: "56px", borderRadius: "50%", background: "#008060", color: "#fff", fontSize: "22px", fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "20px", flexShrink: 0, boxShadow: "0 4px 14px rgba(0,128,96,0.3)", position: "relative", zIndex: 1 }}>
                  {step.n}
                </div>
                <div style={{ fontSize: "17px", fontWeight: 700, color: "#111827", marginBottom: "10px" }}>{step.title}</div>
                <div style={{ fontSize: "14px", color: "#6b7280", lineHeight: 1.65, maxWidth: "280px" }}>{step.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── PRICING ────────────────────────────────── */}
      <section id="pricing" style={{ padding: "80px 40px", background: "#fff" }}>
        <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "20px" }}>
            <div style={{ display: "inline-block", background: "#ede9fe", color: "#6d28d9", fontSize: "12px", fontWeight: 700, padding: "4px 14px", borderRadius: "20px", marginBottom: "16px", textTransform: "uppercase", letterSpacing: "0.08em" }}>Limited time</div>
            <h2 style={{ fontSize: "38px", fontWeight: 900, color: "#111827", letterSpacing: "-0.02em", marginBottom: "14px" }}>Start free. Grow affordably.</h2>
            <p style={{ fontSize: "17px", color: "#6b7280", maxWidth: "460px", margin: "0 auto", lineHeight: 1.7 }}>
              All paid plans include a 7-day free trial. Early Bird deal locks in Unlimited at $9.99/mo — forever.
            </p>
          </div>

          {/* Early bird banner */}
          <div style={{ background: "linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)", borderRadius: "12px", padding: "16px 24px", marginBottom: "32px", marginTop: "28px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <span style={{ fontSize: "22px" }}>🚀</span>
              <div>
                <div style={{ color: "#fff", fontWeight: 800, fontSize: "15px" }}>Early Bird — Unlimited at $9.99/mo</div>
                <div style={{ color: "#c7d2fe", fontSize: "13px" }}>First 100 merchants lock in this price forever</div>
              </div>
            </div>
            <a href={INSTALL_URL} style={{ background: "linear-gradient(90deg, #4f46e5, #7c3aed)", color: "#fff", padding: "10px 20px", borderRadius: "8px", fontWeight: 700, fontSize: "13px", whiteSpace: "nowrap" }}>
              Claim your spot →
            </a>
          </div>

          <div className="mo-pricing-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "20px", alignItems: "start" }}>
            {/* Free */}
            <PricingCard
              tier="Free"
              price="$0"
              period="/month"
              desc="Try MaddOptions risk-free."
              cta="Get Started Free"
              ctaHref={INSTALL_URL}
              features={[
                "Up to 2 option sets",
                "Core field types",
                "Up to 5 product assignments",
                "3 starter templates",
                "Community support",
              ]}
            />
            {/* Pro */}
            <PricingCard
              tier="Pro"
              price="$9.99"
              period="/month"
              desc="Best for growing stores."
              cta="Start 7-day Free Trial"
              ctaHref={INSTALL_URL}
              highlighted
              badge="⭐ MOST POPULAR"
              features={[
                "Unlimited option sets",
                "All 15+ field types",
                "Unlimited assignments",
                "Conditional logic",
                "Price add-ons",
                "10 professional templates",
                "Import & export",
                "Priority email support",
              ]}
            />
            {/* Unlimited */}
            <PricingCard
              tier="Unlimited"
              price="$9.99"
              strikePrice="$19.99"
              period="/month"
              desc="Lock in the lowest price forever."
              cta="Claim Early Bird Spot"
              ctaHref={INSTALL_URL}
              earlyBird
              badge="🔥 EARLY BIRD"
              features={[
                "Everything in Pro",
                "Multi-language translations",
                "20+ premium templates",
                "Revenue report",
                "Min / max quantity controls",
                "Advanced features & upsells",
                "Dedicated priority support",
                "Early access to new features",
              ]}
            />
          </div>
        </div>
      </section>

      {/* ── TESTIMONIALS ───────────────────────────── */}
      <section style={{ padding: "80px 40px", background: "#f8fafc" }}>
        <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "52px" }}>
            <h2 style={{ fontSize: "38px", fontWeight: 900, color: "#111827", letterSpacing: "-0.02em", marginBottom: "12px" }}>Merchants love it</h2>
            <p style={{ fontSize: "17px", color: "#6b7280" }}>Real results from real Shopify stores.</p>
          </div>
          <div className="mo-testimonials-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "20px" }}>
            {TESTIMONIALS.map(t => (
              <div key={t.name} style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: "14px", padding: "28px" }}>
                <Stars n={t.stars} />
                <p style={{ fontSize: "14px", color: "#374151", lineHeight: 1.75, marginBottom: "20px" }}>"{t.quote}"</p>
                <div style={{ borderTop: "1px solid #f3f4f6", paddingTop: "16px" }}>
                  <div style={{ fontWeight: 700, color: "#111827", fontSize: "14px" }}>{t.name}</div>
                  <div style={{ fontSize: "12px", color: "#9ca3af", marginTop: "2px" }}>{t.store}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FAQ ─────────────────────────────────────── */}
      <section id="faq" style={{ padding: "80px 40px", background: "#fff" }}>
        <div style={{ maxWidth: "720px", margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "48px" }}>
            <h2 style={{ fontSize: "38px", fontWeight: 900, color: "#111827", letterSpacing: "-0.02em", marginBottom: "12px" }}>Frequently asked questions</h2>
            <p style={{ fontSize: "17px", color: "#6b7280" }}>Everything you need to know before getting started.</p>
          </div>
          <div style={{ display: "grid", gap: "10px" }}>
            {FAQS.map(item => (
              <details key={item.q} className="mo-faq-item" style={{ border: "1px solid #e5e7eb", borderRadius: "12px", overflow: "hidden" }}>
                <summary style={{ padding: "18px 20px", cursor: "pointer", fontWeight: 600, fontSize: "15px", color: "#111827", display: "flex", justifyContent: "space-between", alignItems: "center", background: "#fff", userSelect: "none" }}>
                  {item.q}
                  <span style={{ color: "#9ca3af", fontSize: "18px", marginLeft: "16px", flexShrink: 0 }}>+</span>
                </summary>
                <div style={{ padding: "0 20px 18px", fontSize: "14px", color: "#6b7280", lineHeight: 1.75 }}>
                  {item.a}
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA BANNER ─────────────────────────────── */}
      <section style={{ padding: "80px 40px", background: "linear-gradient(135deg, #064e3b 0%, #008060 100%)" }}>
        <div style={{ maxWidth: "700px", margin: "0 auto", textAlign: "center" }}>
          <h2 style={{ fontSize: "40px", fontWeight: 900, color: "#fff", letterSpacing: "-0.02em", marginBottom: "16px", lineHeight: 1.2 }}>
            Ready to build options your customers love?
          </h2>
          <p style={{ fontSize: "17px", color: "#a7f3d0", marginBottom: "36px", lineHeight: 1.7 }}>
            Install free in seconds. No credit card required to start. 7-day free trial on paid plans.
          </p>
          <a href={INSTALL_URL} style={{ display: "inline-flex", alignItems: "center", gap: "10px", background: "#fff", color: "#008060", padding: "16px 32px", borderRadius: "12px", fontWeight: 800, fontSize: "17px", boxShadow: "0 8px 24px rgba(0,0,0,0.2)", transition: "transform 0.15s" }}>
            <ShopifyIcon color="#008060" />
            Add MaddOptions to Shopify
          </a>
          <div style={{ marginTop: "20px", fontSize: "13px", color: "#6ee7b7" }}>
            Free plan available · No theme editing · Works with all Shopify themes
          </div>
        </div>
      </section>

      {/* ── FOOTER ─────────────────────────────────── */}
      <footer style={{ background: "#111827", padding: "48px 40px" }}>
        <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "32px", marginBottom: "40px" }}>
            <div style={{ maxWidth: "280px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "14px" }}>
                <div style={{ width: "32px", height: "32px", background: "#008060", borderRadius: "7px", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 900, fontSize: "15px" }}>M</div>
                <span style={{ color: "#fff", fontWeight: 800, fontSize: "17px" }}>MaddOptions</span>
              </div>
              <p style={{ fontSize: "13px", color: "#9ca3af", lineHeight: 1.7 }}>
                Custom product options for Shopify merchants. Build beautiful, powerful option sets with no code required.
              </p>
            </div>
            <div style={{ display: "flex", gap: "60px", flexWrap: "wrap" }}>
              <div>
                <div style={{ fontSize: "12px", fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "14px" }}>Product</div>
                {["Features", "Pricing", "How it works", "Templates"].map(l => (
                  <div key={l} style={{ marginBottom: "10px" }}>
                    <a href={l === "Templates" ? "#preview" : `#${l.toLowerCase().replace(/ /g, "-")}`} style={{ fontSize: "13px", color: "#9ca3af" }}>{l}</a>
                  </div>
                ))}
              </div>
              <div>
                <div style={{ fontSize: "12px", fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "14px" }}>Legal</div>
                {[
                  { label: "Privacy Policy", href: "/privacy" },
                ].map(l => (
                  <div key={l.label} style={{ marginBottom: "10px" }}>
                    <a href={l.href} style={{ fontSize: "13px", color: "#9ca3af" }}>{l.label}</a>
                  </div>
                ))}
              </div>
              <div>
                <div style={{ fontSize: "12px", fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "14px" }}>Install</div>
                <div style={{ marginBottom: "10px" }}>
                  <a href={INSTALL_URL} style={{ fontSize: "13px", color: "#34d399", fontWeight: 600 }}>Shopify App Store →</a>
                </div>
              </div>
            </div>
          </div>
          <div style={{ borderTop: "1px solid #1f2937", paddingTop: "24px", display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
            <div style={{ fontSize: "13px", color: "#6b7280" }}>© {new Date().getFullYear()} MaddOptions. All rights reserved.</div>
            <div style={{ fontSize: "13px", color: "#6b7280" }}>Built for Shopify merchants worldwide.</div>
          </div>
        </div>
      </footer>

    </div>
  );
}

function ShopifyIcon({ color = "#fff" }) {
  return (
    <svg width="18" height="18" viewBox="0 0 109 124" fill={color} xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
      <path d="M74.7 14.8s-.3-.2-1-.2c-.5 0-1.3.2-2.2.6C69.9 7 65.2 2 59.4 2c-.4 0-.7 0-1.1.1C56.6.8 54.9 0 53 0c-14.8 0-21.9 18.5-24.1 27.9-5.8 1.8-9.9 3.1-10.4 3.2-3.2 1-3.3 1.1-3.7 4.1C14.5 37.6 3 128.4 3 128.4l76.3 13.2 24.7-5.6S74.7 14.8 74.7 14.8zM56.7 20.6l-10.2 3.2c2-7.8 5.9-11.6 9.3-13 .8 2.5 1 6 .9 9.8zm-5.5-17.4c.6 0 1.2.2 1.8.5-4.3 2-8.9 7.1-10.9 17.3l-8.2 2.5c2.4-8.3 8.1-20.3 17.3-20.3zm4.3 68.6l-13.8-3.3c1.9-7.5 5.4-11.3 8.5-12.7.5 4.8 3.4 13.2 5.3 16zm-5-21.9c-5 1.6-10.6 8.2-11.9 22.5l-9.1-2.2c2-10.1 8.8-27.2 19.2-24.2l1.8 3.9z" />
    </svg>
  );
}

function PricingCard({ tier, price, strikePrice, period, desc, cta, ctaHref, features, highlighted = false, earlyBird = false, badge }) {
  const accent = earlyBird ? "#6d28d9" : highlighted ? "#008060" : "#6b7280";
  const borderColor = earlyBird ? "#6366f1" : highlighted ? "#008060" : "#e5e7eb";
  const badgeBg = earlyBird ? "linear-gradient(90deg,#4f46e5,#7c3aed)" : "#008060";

  return (
    <div style={{ background: "#fff", border: `2px solid ${borderColor}`, borderRadius: "16px", padding: "28px 24px", position: "relative", display: "flex", flexDirection: "column" }}>
      {badge && (
        <div style={{ position: "absolute", top: "-13px", left: "50%", transform: "translateX(-50%)", background: badgeBg, color: "#fff", fontSize: "11px", fontWeight: 800, padding: "3px 14px", borderRadius: "20px", whiteSpace: "nowrap", letterSpacing: "0.04em" }}>
          {badge}
        </div>
      )}
      <div style={{ fontSize: "13px", fontWeight: 700, color: accent, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "8px" }}>{tier}</div>
      {strikePrice && (
        <div style={{ fontSize: "13px", color: "#9ca3af", textDecoration: "line-through", marginBottom: "2px" }}>{strikePrice}/mo regular</div>
      )}
      <div style={{ marginBottom: "4px" }}>
        <span style={{ fontSize: "40px", fontWeight: 900, color: "#111827" }}>{price}</span>
        <span style={{ fontSize: "15px", color: "#6b7280" }}>{period}</span>
        {earlyBird && <span style={{ marginLeft: "8px", background: "#ede9fe", color: "#6d28d9", fontSize: "11px", fontWeight: 800, padding: "2px 8px", borderRadius: "10px" }}>Early Bird</span>}
      </div>
      <div style={{ fontSize: "13px", color: earlyBird ? "#6d28d9" : "#9ca3af", marginBottom: "20px", fontWeight: earlyBird ? 600 : 400, minHeight: "36px" }}>
        {earlyBird ? "Lock in this price forever — won't increase" : desc}
      </div>
      <a
        href={ctaHref}
        style={{
          display: "block", width: "100%", padding: "11px 18px", borderRadius: "8px", border: "none",
          background: earlyBird ? "linear-gradient(90deg,#4f46e5,#7c3aed)" : highlighted ? "#008060" : "#f3f4f6",
          color: (earlyBird || highlighted) ? "#fff" : "#374151",
          fontWeight: 700, cursor: "pointer", fontSize: "14px", textAlign: "center",
          marginBottom: "20px", boxShadow: highlighted ? "0 4px 14px rgba(0,128,96,0.3)" : earlyBird ? "0 4px 14px rgba(99,102,241,0.3)" : "none",
        }}
      >
        {cta}
      </a>
      <div style={{ borderTop: "1px solid #f3f4f6", paddingTop: "16px", display: "flex", flexDirection: "column", gap: "8px" }}>
        {features.map(f => (
          <div key={f} style={{ display: "flex", alignItems: "flex-start", gap: "8px", fontSize: "13px", color: "#374151" }}>
            <span style={{ color: "#008060", fontWeight: 700, flexShrink: 0 }}>✓</span>
            {f}
          </div>
        ))}
      </div>
    </div>
  );
}

function AppMockup() {
  return (
    <div style={{
      background: "#fff",
      border: "1px solid #e5e7eb",
      borderRadius: "18px",
      padding: "20px",
      boxShadow: "0 20px 60px rgba(0,0,0,0.12), 0 4px 12px rgba(0,0,0,0.06)",
    }}>
      {/* Product image placeholder */}
      <div style={{ background: "linear-gradient(135deg, #f0fdf9 0%, #d1fae5 100%)", borderRadius: "12px", height: "180px", marginBottom: "16px", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: "40px", marginBottom: "8px" }}>👕</div>
          <div style={{ fontSize: "13px", color: "#065f46", fontWeight: 600 }}>Classic Unisex Hoodie</div>
          <div style={{ fontSize: "18px", color: "#008060", fontWeight: 800, marginTop: "4px" }}>$49.00</div>
        </div>
      </div>
      {/* Option fields */}
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <MockField label="Color" type="swatches" />
        <MockField label="Size" type="size" />
        <MockField label="Add Embroidery?" type="toggle" />
        <MockField label="Embroidery Text" type="text" conditional />
      </div>
      <div style={{ marginTop: "16px", background: "#008060", color: "#fff", borderRadius: "8px", padding: "12px", textAlign: "center", fontWeight: 700, fontSize: "14px" }}>
        Add to Cart
      </div>
    </div>
  );
}

function MockField({ label, type, conditional }) {
  return (
    <div style={{ opacity: conditional ? 0.6 : 1 }}>
      <div style={{ fontSize: "11px", fontWeight: 700, color: "#6b7280", marginBottom: "6px", display: "flex", alignItems: "center", gap: "6px" }}>
        {label}
        {conditional && <span style={{ background: "#fef3c7", color: "#92400e", fontSize: "10px", padding: "1px 6px", borderRadius: "4px" }}>shows when toggle is ON</span>}
      </div>
      {type === "swatches" && (
        <div style={{ display: "flex", gap: "8px" }}>
          {["#111827", "#ef4444", "#008060", "#3b82f6", "#f59e0b"].map(c => (
            <div key={c} style={{ width: "28px", height: "28px", borderRadius: "50%", background: c, border: c === "#008060" ? "3px solid #008060" : "2px solid #e5e7eb", outline: c === "#008060" ? "2px solid #008060" : "none", outlineOffset: "2px" }} />
          ))}
        </div>
      )}
      {type === "size" && (
        <div style={{ display: "flex", gap: "6px" }}>
          {["XS", "S", "M", "L", "XL"].map((s, i) => (
            <div key={s} style={{ padding: "5px 10px", borderRadius: "6px", border: i === 2 ? "2px solid #008060" : "1px solid #e5e7eb", fontSize: "12px", fontWeight: 600, color: i === 2 ? "#008060" : "#6b7280", background: i === 2 ? "#f0fdf9" : "#fff" }}>{s}</div>
          ))}
        </div>
      )}
      {type === "toggle" && (
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div style={{ width: "40px", height: "22px", borderRadius: "11px", background: "#008060", position: "relative" }}>
            <div style={{ position: "absolute", right: "3px", top: "3px", width: "16px", height: "16px", borderRadius: "50%", background: "#fff" }} />
          </div>
          <span style={{ fontSize: "12px", color: "#374151" }}>Yes, add embroidery (+$8.00)</span>
        </div>
      )}
      {type === "text" && (
        <div style={{ border: "1px solid #e5e7eb", borderRadius: "6px", padding: "8px 10px", fontSize: "12px", color: "#9ca3af", background: "#fafafa" }}>
          Enter your text here…
        </div>
      )}
    </div>
  );
}
