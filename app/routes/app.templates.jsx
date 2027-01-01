import { useState } from "react";
import { useFetcher } from "react-router";
import {
  Page,
  Layout,
  Card,
  Text,
  Button,
  BlockStack,
  InlineStack,
  InlineGrid,
  Box,
} from "@shopify/polaris";
import prisma from "../db.server";
import { requireAdmin } from "../auth.server";

const TEMPLATES = [
  {
    id: "gift-box", icon: "🎁", name: "Gift Box", desc: "Gift message, wrapping style, and ribbon colour options.", accent: "#5c6ac4",
    preview: ["Text · Gift message", "Dropdown · Wrapping style", "Color Swatch · Ribbon colour"],
    fields: [
      { label: "Gift message", type: "textarea", isRequired: false, helpText: "Leave a personal note for the recipient.", placeholder: "Write your message here…", sortOrder: 0, choices: [] },
      { label: "Wrapping style", type: "dropdown", isRequired: true, helpText: "", placeholder: "", sortOrder: 1, choices: [{ label: "Standard", value: "standard", sortOrder: 0 }, { label: "Premium", value: "premium", sortOrder: 1 }, { label: "Luxury", value: "luxury", sortOrder: 2 }] },
      { label: "Ribbon colour", type: "color", isRequired: false, helpText: "", placeholder: "", sortOrder: 2, choices: [{ label: "Red", value: "red", colorHex: "#ef4444", sortOrder: 0 }, { label: "Gold", value: "gold", colorHex: "#f59e0b", sortOrder: 1 }, { label: "Silver", value: "silver", colorHex: "#9ca3af", sortOrder: 2 }, { label: "White", value: "white", colorHex: "#f9fafb", sortOrder: 3 }] },
    ],
  },
  {
    id: "engraving", icon: "✍️", name: "Engraving / Monogram", desc: "Text input with font choice for personalised engraved items.", accent: "#007ace",
    preview: ["Text · Engraving text", "Dropdown · Font style", "Toggle · Add engraving"],
    fields: [
      { label: "Engraving text", type: "text", isRequired: true, helpText: "Max 30 characters.", placeholder: "Your initials or message…", sortOrder: 0, choices: [] },
      { label: "Font style", type: "dropdown", isRequired: true, helpText: "", placeholder: "", sortOrder: 1, choices: [{ label: "Classic Serif", value: "serif", sortOrder: 0 }, { label: "Modern Sans", value: "sans", sortOrder: 1 }, { label: "Script", value: "script", sortOrder: 2 }, { label: "Block Capitals", value: "block", sortOrder: 3 }] },
      { label: "Add engraving", type: "toggle", isRequired: false, helpText: "Toggle off to skip engraving.", placeholder: "", sortOrder: 2, choices: [] },
    ],
  },
  {
    id: "personalized-text", icon: "🖊", name: "Personalised Print", desc: "Multi-line message input with print position selector.", accent: "#008060",
    preview: ["Textarea · Personal message", "Dropdown · Print position"],
    fields: [
      { label: "Personal message", type: "textarea", isRequired: false, helpText: "Up to 200 characters.", placeholder: "Type your message…", sortOrder: 0, choices: [] },
      { label: "Print position", type: "dropdown", isRequired: true, helpText: "", placeholder: "", sortOrder: 1, choices: [{ label: "Front", value: "front", sortOrder: 0 }, { label: "Back", value: "back", sortOrder: 1 }, { label: "Left sleeve", value: "left_sleeve", sortOrder: 2 }, { label: "Right sleeve", value: "right_sleeve", sortOrder: 3 }] },
    ],
  },
  {
    id: "file-upload", icon: "📎", name: "File Upload", desc: "Let customers upload artwork, logos, or proof files.", accent: "#f49342",
    preview: ["File upload · Design file", "Text · Print instructions"],
    fields: [
      { label: "Design file", type: "file_upload", isRequired: true, helpText: "Accepted: JPG, PNG, PDF, AI, EPS", placeholder: "", sortOrder: 0, configJson: JSON.stringify({ accept: ".jpg,.jpeg,.png,.pdf,.ai,.eps", maxMb: 25 }), choices: [] },
      { label: "Print instructions", type: "text", isRequired: false, helpText: "Any specific notes for our print team.", placeholder: "e.g. Keep colours as-is, no bleed needed", sortOrder: 1, choices: [] },
    ],
  },
  {
    id: "size-color", icon: "🎨", name: "Size & Colour", desc: "Classic size dropdown with colour swatch selector.", accent: "#de3618",
    preview: ["Dropdown · Size", "Color Swatch · Colour"],
    fields: [
      { label: "Size", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select a size…", sortOrder: 0, choices: [{ label: "XS", value: "xs", sortOrder: 0 }, { label: "S", value: "s", sortOrder: 1 }, { label: "M", value: "m", sortOrder: 2 }, { label: "L", value: "l", sortOrder: 3 }, { label: "XL", value: "xl", sortOrder: 4 }, { label: "XXL", value: "xxl", sortOrder: 5 }] },
      { label: "Colour", type: "color", isRequired: true, helpText: "", placeholder: "", sortOrder: 1, choices: [{ label: "Black", value: "black", colorHex: "#111827", sortOrder: 0 }, { label: "White", value: "white", colorHex: "#f9fafb", sortOrder: 1 }, { label: "Navy", value: "navy", colorHex: "#1e3a5f", sortOrder: 2 }, { label: "Red", value: "red", colorHex: "#ef4444", sortOrder: 3 }, { label: "Grey", value: "grey", colorHex: "#9ca3af", sortOrder: 4 }] },
    ],
  },
  {
    id: "ring-jewelry", icon: "💍", name: "Jewellery Size & Material", desc: "Ring size picker, metal type, and optional personalisation.", accent: "#b45309",
    preview: ["Dropdown · Ring size", "Dropdown · Metal type", "Text · Personalisation"],
    fields: [
      { label: "Ring size", type: "dropdown", isRequired: true, helpText: "Not sure of your size? See our sizing guide.", placeholder: "Select ring size…", sortOrder: 0, choices: [{ label: "J (UK) / 5 (US)", value: "j5", sortOrder: 0 }, { label: "L (UK) / 6 (US)", value: "l6", sortOrder: 1 }, { label: "N (UK) / 7 (US)", value: "n7", sortOrder: 2 }, { label: "P (UK) / 8 (US)", value: "p8", sortOrder: 3 }, { label: "R (UK) / 9 (US)", value: "r9", sortOrder: 4 }, { label: "T (UK) / 10 (US)", value: "t10", sortOrder: 5 }] },
      { label: "Metal type", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select metal…", sortOrder: 1, choices: [{ label: "Sterling Silver", value: "silver", sortOrder: 0 }, { label: "Yellow Gold 9ct", value: "gold_9ct", sortOrder: 1 }, { label: "Yellow Gold 18ct", value: "gold_18ct", sortOrder: 2 }, { label: "Rose Gold 9ct", value: "rose_gold", sortOrder: 3 }, { label: "Platinum", value: "platinum", sortOrder: 4 }] },
      { label: "Personalisation", type: "text", isRequired: false, helpText: "Up to 20 characters. Leave blank if not required.", placeholder: "e.g. Forever & Always", sortOrder: 2, choices: [] },
    ],
  },
  {
    id: "custom-apparel", icon: "👕", name: "Custom Apparel", desc: "Full apparel customisation — size, colour, design upload, and placement.", accent: "#1d4ed8",
    preview: ["Dropdown · Size", "Color Swatch · Garment colour", "File upload · Your design", "Dropdown · Print placement"],
    fields: [
      { label: "Size", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select a size…", sortOrder: 0, choices: [{ label: "XS", value: "xs", sortOrder: 0 }, { label: "S", value: "s", sortOrder: 1 }, { label: "M", value: "m", sortOrder: 2 }, { label: "L", value: "l", sortOrder: 3 }, { label: "XL", value: "xl", sortOrder: 4 }, { label: "2XL", value: "xxl", sortOrder: 5 }, { label: "3XL", value: "xxxl", sortOrder: 6 }] },
      { label: "Garment colour", type: "color", isRequired: true, helpText: "", placeholder: "", sortOrder: 1, choices: [{ label: "White", value: "white", colorHex: "#f9fafb", sortOrder: 0 }, { label: "Black", value: "black", colorHex: "#111827", sortOrder: 1 }, { label: "Navy", value: "navy", colorHex: "#1e3a5f", sortOrder: 2 }, { label: "Grey", value: "grey", colorHex: "#9ca3af", sortOrder: 3 }, { label: "Red", value: "red", colorHex: "#ef4444", sortOrder: 4 }, { label: "Royal Blue", value: "royal", colorHex: "#2563eb", sortOrder: 5 }] },
      { label: "Your design", type: "file_upload", isRequired: false, helpText: "Upload a JPG, PNG, PDF, or AI file. Max 50 MB.", placeholder: "", sortOrder: 2, configJson: JSON.stringify({ accept: ".jpg,.jpeg,.png,.pdf,.ai,.eps,.svg", maxMb: 50 }), choices: [] },
      { label: "Print placement", type: "dropdown", isRequired: true, helpText: "", placeholder: "Where to print…", sortOrder: 3, choices: [{ label: "Centre front", value: "centre_front", sortOrder: 0 }, { label: "Centre back", value: "centre_back", sortOrder: 1 }, { label: "Left chest", value: "left_chest", sortOrder: 2 }, { label: "Right chest", value: "right_chest", sortOrder: 3 }, { label: "Full back", value: "full_back", sortOrder: 4 }] },
    ],
  },
  {
    id: "made-to-order", icon: "📐", name: "Made to Order", desc: "Custom dimensions, material choice, and finish options.", accent: "#6d28d9",
    preview: ["Text · Width (cm)", "Text · Height (cm)", "Dropdown · Material", "Dropdown · Finish"],
    fields: [
      { label: "Width (cm)", type: "text", isRequired: true, helpText: "Enter the width in centimetres.", placeholder: "e.g. 60", sortOrder: 0, choices: [] },
      { label: "Height (cm)", type: "text", isRequired: true, helpText: "Enter the height in centimetres.", placeholder: "e.g. 40", sortOrder: 1, choices: [] },
      { label: "Material", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select material…", sortOrder: 2, choices: [{ label: "Oak", value: "oak", sortOrder: 0 }, { label: "Walnut", value: "walnut", sortOrder: 1 }, { label: "Pine", value: "pine", sortOrder: 2 }, { label: "MDF", value: "mdf", sortOrder: 3 }, { label: "Acrylic", value: "acrylic", sortOrder: 4 }, { label: "Aluminium", value: "aluminium", sortOrder: 5 }] },
      { label: "Finish", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select finish…", sortOrder: 3, choices: [{ label: "Natural / Unfinished", value: "natural", sortOrder: 0 }, { label: "Matte", value: "matte", sortOrder: 1 }, { label: "Gloss", value: "gloss", sortOrder: 2 }, { label: "Satin", value: "satin", sortOrder: 3 }, { label: "Distressed", value: "distressed", sortOrder: 4 }] },
      { label: "Special instructions", type: "textarea", isRequired: false, helpText: "", placeholder: "Any additional notes for production…", sortOrder: 4, choices: [] },
    ],
  },
  {
    id: "pet-accessories", icon: "🐾", name: "Pet Accessories", desc: "Pet name embroidery with size and colour options.", accent: "#d97706",
    preview: ["Text · Pet's name", "Dropdown · Size", "Color Swatch · Colour"],
    fields: [
      { label: "Pet's name", type: "text", isRequired: true, helpText: "We will embroider this name on your item.", placeholder: "e.g. Buddy", sortOrder: 0, choices: [] },
      { label: "Breed / type", type: "text", isRequired: false, helpText: "Optional — helps us personalise further.", placeholder: "e.g. Golden Retriever", sortOrder: 1, choices: [] },
      { label: "Size", type: "dropdown", isRequired: true, helpText: "Measure your pet's neck or chest for the best fit.", placeholder: "Select a size…", sortOrder: 2, choices: [{ label: "XS (neck 20–25cm)", value: "xs", sortOrder: 0 }, { label: "S (neck 25–35cm)", value: "s", sortOrder: 1 }, { label: "M (neck 35–45cm)", value: "m", sortOrder: 2 }, { label: "L (neck 45–55cm)", value: "l", sortOrder: 3 }, { label: "XL (neck 55cm+)", value: "xl", sortOrder: 4 }] },
      { label: "Colour", type: "color", isRequired: true, helpText: "", placeholder: "", sortOrder: 3, choices: [{ label: "Red", value: "red", colorHex: "#ef4444", sortOrder: 0 }, { label: "Blue", value: "blue", colorHex: "#3b82f6", sortOrder: 1 }, { label: "Pink", value: "pink", colorHex: "#ec4899", sortOrder: 2 }, { label: "Green", value: "green", colorHex: "#22c55e", sortOrder: 3 }, { label: "Purple", value: "purple", colorHex: "#a855f7", sortOrder: 4 }, { label: "Black", value: "black", colorHex: "#111827", sortOrder: 5 }] },
    ],
  },
  {
    id: "corporate-order", icon: "🏢", name: "Corporate / Bulk Order", desc: "Company branding details and bulk quantity for B2B orders.", accent: "#374151",
    preview: ["Text · Company name", "Text · Contact name", "Dropdown · Quantity", "File upload · Logo"],
    fields: [
      { label: "Company name", type: "text", isRequired: true, helpText: "", placeholder: "e.g. Acme Ltd", sortOrder: 0, choices: [] },
      { label: "Contact name", type: "text", isRequired: true, helpText: "Who should we address the order to?", placeholder: "e.g. Jane Smith", sortOrder: 1, choices: [] },
      { label: "Department / team", type: "text", isRequired: false, helpText: "", placeholder: "e.g. Marketing", sortOrder: 2, choices: [] },
      { label: "Quantity", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select quantity…", sortOrder: 3, choices: [{ label: "10–24 units", value: "10", sortOrder: 0 }, { label: "25–49 units", value: "25", sortOrder: 1 }, { label: "50–99 units", value: "50", sortOrder: 2 }, { label: "100–249 units", value: "100", sortOrder: 3 }, { label: "250+ units", value: "250", sortOrder: 4 }] },
      { label: "Company logo", type: "file_upload", isRequired: false, helpText: "Upload SVG, AI, EPS or high-res PNG.", placeholder: "", sortOrder: 4, configJson: JSON.stringify({ accept: ".svg,.ai,.eps,.png,.pdf", maxMb: 20 }), choices: [] },
      { label: "Additional notes", type: "textarea", isRequired: false, helpText: "", placeholder: "Special requirements, deadline, PO number…", sortOrder: 5, choices: [] },
    ],
  },
  {
    id: "tech-accessories", icon: "📱", name: "Tech Accessories", desc: "Device model, colour, and storage option selector.", accent: "#0ea5e9",
    preview: ["Dropdown · Device model", "Color Swatch · Colour", "Dropdown · Storage"],
    fields: [
      { label: "Device model", type: "dropdown", isRequired: true, helpText: "Select the exact model for the correct fit.", placeholder: "Select model…", sortOrder: 0, choices: [{ label: "iPhone 16 Pro", value: "iphone_16_pro", sortOrder: 0 }, { label: "iPhone 16", value: "iphone_16", sortOrder: 1 }, { label: "iPhone 15 Pro", value: "iphone_15_pro", sortOrder: 2 }, { label: "iPhone 15", value: "iphone_15", sortOrder: 3 }, { label: "Samsung Galaxy S25", value: "s25", sortOrder: 4 }, { label: "Samsung Galaxy S24", value: "s24", sortOrder: 5 }, { label: "Google Pixel 9", value: "pixel_9", sortOrder: 6 }] },
      { label: "Case colour", type: "color", isRequired: true, helpText: "", placeholder: "", sortOrder: 1, choices: [{ label: "Clear", value: "clear", colorHex: "#f3f4f6", sortOrder: 0 }, { label: "Black", value: "black", colorHex: "#111827", sortOrder: 1 }, { label: "White", value: "white", colorHex: "#f9fafb", sortOrder: 2 }, { label: "Navy", value: "navy", colorHex: "#1e3a5f", sortOrder: 3 }, { label: "Mauve", value: "mauve", colorHex: "#c4b5fd", sortOrder: 4 }, { label: "Olive", value: "olive", colorHex: "#78716c", sortOrder: 5 }] },
      { label: "Engraving text", type: "text", isRequired: false, helpText: "Optional — we will laser-engrave on the back.", placeholder: "e.g. Your name or a short message", sortOrder: 2, choices: [] },
    ],
  },
  {
    id: "event-catering", icon: "🥂", name: "Events & Catering", desc: "Event date, dietary requirements, and seating preferences.", accent: "#be185d",
    preview: ["Text · Event date", "Dropdown · Dietary requirements", "Dropdown · Seating preference", "Textarea · Special requests"],
    fields: [
      { label: "Event date", type: "text", isRequired: true, helpText: "Enter in DD/MM/YYYY format.", placeholder: "e.g. 14/02/2026", sortOrder: 0, choices: [] },
      { label: "Number of guests", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select…", sortOrder: 1, choices: [{ label: "1–10", value: "10", sortOrder: 0 }, { label: "11–25", value: "25", sortOrder: 1 }, { label: "26–50", value: "50", sortOrder: 2 }, { label: "51–100", value: "100", sortOrder: 3 }, { label: "100+", value: "100+", sortOrder: 4 }] },
      { label: "Dietary requirements", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select…", sortOrder: 2, choices: [{ label: "No restrictions", value: "none", sortOrder: 0 }, { label: "Vegetarian", value: "vegetarian", sortOrder: 1 }, { label: "Vegan", value: "vegan", sortOrder: 2 }, { label: "Gluten-free", value: "gf", sortOrder: 3 }, { label: "Mixed (please specify below)", value: "mixed", sortOrder: 4 }] },
      { label: "Special requests", type: "textarea", isRequired: false, helpText: "", placeholder: "Allergies, room layout, AV requirements…", sortOrder: 3, choices: [] },
    ],
  },
  {
    id: "subscription-box", icon: "📬", name: "Subscription Box", desc: "Frequency, quantity, and personalisation preferences for subscriptions.", accent: "#7c3aed",
    preview: ["Dropdown · Delivery frequency", "Dropdown · Box size", "Dropdown · Preference"],
    fields: [
      { label: "Delivery frequency", type: "dropdown", isRequired: true, helpText: "", placeholder: "How often would you like delivery?", sortOrder: 0, choices: [{ label: "Weekly", value: "weekly", sortOrder: 0 }, { label: "Fortnightly", value: "fortnightly", sortOrder: 1 }, { label: "Monthly", value: "monthly", sortOrder: 2 }, { label: "Bi-monthly", value: "bimonthly", sortOrder: 3 }, { label: "Quarterly", value: "quarterly", sortOrder: 4 }] },
      { label: "Box size", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select…", sortOrder: 1, choices: [{ label: "Small (1–2 people)", value: "small", sortOrder: 0 }, { label: "Medium (3–4 people)", value: "medium", sortOrder: 1 }, { label: "Large (5+ people)", value: "large", sortOrder: 2 }] },
      { label: "Dietary preference", type: "dropdown", isRequired: false, helpText: "We will curate your box based on this.", placeholder: "Any preference?", sortOrder: 2, choices: [{ label: "No preference", value: "none", sortOrder: 0 }, { label: "Vegetarian", value: "vegetarian", sortOrder: 1 }, { label: "Vegan", value: "vegan", sortOrder: 2 }, { label: "Gluten-free", value: "gf", sortOrder: 3 }, { label: "Nut-free", value: "nut_free", sortOrder: 4 }] },
      { label: "Recipient name", type: "text", isRequired: false, helpText: "We will include a personalised label if provided.", placeholder: "e.g. Sarah Johnson", sortOrder: 3, choices: [] },
    ],
  },
  {
    id: "bundle", icon: "📦", name: "Product Bundle", desc: "Let customers build their own bundle with item and size selection.", accent: "#0891b2",
    preview: ["Dropdown · Bundle items", "Dropdown · Bundle size"],
    fields: [
      { label: "Choose items", type: "dropdown", isRequired: true, helpText: "Select the items to include.", placeholder: "", sortOrder: 0, choices: [{ label: "Item A", value: "item_a", sortOrder: 0 }, { label: "Item B", value: "item_b", sortOrder: 1 }, { label: "Item C", value: "item_c", sortOrder: 2 }, { label: "Item D", value: "item_d", sortOrder: 3 }] },
      { label: "Bundle size", type: "dropdown", isRequired: true, helpText: "", placeholder: "", sortOrder: 1, choices: [{ label: "Small – 2 items", value: "small", sortOrder: 0 }, { label: "Medium – 4 items", value: "medium", sortOrder: 1 }, { label: "Large – 6 items", value: "large", sortOrder: 2 }] },
    ],
  },
  {
    id: "size-chart", icon: "📏", name: "Size Chart & Fit Guide", desc: "Garment measurements and preferred fit style for made-to-measure clothing.", accent: "#0891b2",
    preview: ["Text · Chest (cm)", "Text · Waist (cm)", "Text · Hip (cm)", "Dropdown · Preferred fit"],
    fields: [
      { label: "Chest (cm)", type: "text", isRequired: true, helpText: "Measure around the fullest part of your chest.", placeholder: "e.g. 96", sortOrder: 0, choices: [] },
      { label: "Waist (cm)", type: "text", isRequired: true, helpText: "Measure around your natural waistline.", placeholder: "e.g. 80", sortOrder: 1, choices: [] },
      { label: "Hip (cm)", type: "text", isRequired: false, helpText: "Measure around the fullest part of your hips.", placeholder: "e.g. 102", sortOrder: 2, choices: [] },
      { label: "Height (cm)", type: "text", isRequired: false, helpText: "Your full height in centimetres.", placeholder: "e.g. 175", sortOrder: 3, choices: [] },
      { label: "Preferred fit", type: "dropdown", isRequired: true, helpText: "How would you like the garment to fit?", placeholder: "Select fit…", sortOrder: 4, choices: [{ label: "Slim – close to body", value: "slim", sortOrder: 0 }, { label: "Regular – classic fit", value: "regular", sortOrder: 1 }, { label: "Relaxed – loose fit", value: "relaxed", sortOrder: 2 }, { label: "Oversized", value: "oversized", sortOrder: 3 }] },
      { label: "Additional fitting notes", type: "textarea", isRequired: false, helpText: "", placeholder: "e.g. Long torso, wide shoulders, narrow hips…", sortOrder: 5, choices: [] },
    ],
  },
  {
    id: "hair-extensions", icon: "💇", name: "Hair Extensions", desc: "Length, colour, texture, weight, and clip-in vs. weft for hair products.", accent: "#9d174d",
    preview: ["Dropdown · Length", "Dropdown · Colour", "Dropdown · Texture", "Dropdown · Weight"],
    fields: [
      { label: "Length", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select length…", sortOrder: 0, choices: [{ label: "12 inch (30 cm)", value: "12", sortOrder: 0 }, { label: "14 inch (35 cm)", value: "14", sortOrder: 1 }, { label: "16 inch (40 cm)", value: "16", sortOrder: 2 }, { label: "18 inch (45 cm)", value: "18", sortOrder: 3 }, { label: "20 inch (50 cm)", value: "20", sortOrder: 4 }] },
      { label: "Colour", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select colour…", sortOrder: 1, choices: [{ label: "Natural Black", value: "natural_black", sortOrder: 0 }, { label: "Dark Brown", value: "dark_brown", sortOrder: 1 }, { label: "Medium Brown", value: "medium_brown", sortOrder: 2 }, { label: "Light Brown", value: "light_brown", sortOrder: 3 }, { label: "Blonde", value: "blonde", sortOrder: 4 }, { label: "Platinum", value: "platinum", sortOrder: 5 }, { label: "Auburn", value: "auburn", sortOrder: 6 }] },
      { label: "Texture", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select texture…", sortOrder: 2, choices: [{ label: "Straight", value: "straight", sortOrder: 0 }, { label: "Body Wave", value: "body_wave", sortOrder: 1 }, { label: "Deep Wave", value: "deep_wave", sortOrder: 2 }, { label: "Loose Curl", value: "loose_curl", sortOrder: 3 }, { label: "Tight Curl", value: "tight_curl", sortOrder: 4 }] },
      { label: "Weight", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select weight…", sortOrder: 3, choices: [{ label: "100g", value: "100g", sortOrder: 0 }, { label: "150g", value: "150g", sortOrder: 1 }, { label: "200g", value: "200g", sortOrder: 2 }] },
    ],
  },
  {
    id: "custom-cake", icon: "🎂", name: "Custom Cake", desc: "Cake size, flavour, filling, inscription, and delivery date for bespoke cakes.", accent: "#db2777",
    preview: ["Dropdown · Size", "Dropdown · Flavour", "Dropdown · Filling", "Text · Inscription"],
    fields: [
      { label: "Cake size (servings)", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select size…", sortOrder: 0, choices: [{ label: "Mini (4 servings)", value: "mini", sortOrder: 0 }, { label: "Small (6–8)", value: "small", sortOrder: 1 }, { label: "Medium (10–12)", value: "medium", sortOrder: 2 }, { label: "Large (15–20)", value: "large", sortOrder: 3 }, { label: "XL (25–30)", value: "xl", sortOrder: 4 }] },
      { label: "Cake flavour", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select flavour…", sortOrder: 1, choices: [{ label: "Vanilla", value: "vanilla", sortOrder: 0 }, { label: "Chocolate", value: "chocolate", sortOrder: 1 }, { label: "Lemon", value: "lemon", sortOrder: 2 }, { label: "Red Velvet", value: "red_velvet", sortOrder: 3 }, { label: "Carrot", value: "carrot", sortOrder: 4 }, { label: "Funfetti", value: "funfetti", sortOrder: 5 }] },
      { label: "Filling / buttercream", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select filling…", sortOrder: 2, choices: [{ label: "Vanilla buttercream", value: "vanilla_bc", sortOrder: 0 }, { label: "Chocolate ganache", value: "ganache", sortOrder: 1 }, { label: "Lemon curd", value: "lemon_curd", sortOrder: 2 }, { label: "Strawberry jam + cream", value: "strawberry", sortOrder: 3 }, { label: "Salted caramel", value: "caramel", sortOrder: 4 }, { label: "Cream cheese", value: "cream_cheese", sortOrder: 5 }] },
      { label: "Cake inscription", type: "text", isRequired: false, helpText: "The text to be written on the cake. Leave blank if no message needed.", placeholder: "e.g. Happy Birthday Sarah!", sortOrder: 3, choices: [] },
      { label: "Icing colour", type: "text", isRequired: false, helpText: "Describe the icing colour or colour scheme.", placeholder: "e.g. Dusty rose and sage green", sortOrder: 4, choices: [] },
      { label: "Allergen information", type: "textarea", isRequired: false, helpText: "", placeholder: "Any allergies or dietary requirements we should know about…", sortOrder: 5, choices: [] },
      { label: "Collection / delivery date", type: "text", isRequired: true, helpText: "DD/MM/YYYY. Please allow at least 5 days notice.", placeholder: "e.g. 25/12/2026", sortOrder: 6, choices: [] },
    ],
  },
  {
    id: "home-decor", icon: "🛋", name: "Home Decor & Soft Furnishings", desc: "Fabric, dimensions, colour scheme, and care instructions for custom home items.", accent: "#065f46",
    preview: ["Dropdown · Fabric", "Text · Width (cm)", "Text · Drop/Length (cm)", "Dropdown · Colour scheme"],
    fields: [
      { label: "Fabric", type: "dropdown", isRequired: true, helpText: "All fabrics are pre-washed and pre-shrunk.", placeholder: "Select fabric…", sortOrder: 0, choices: [{ label: "Cotton Percale", value: "cotton_percale", sortOrder: 0 }, { label: "Linen", value: "linen", sortOrder: 1 }, { label: "Velvet", value: "velvet", sortOrder: 2 }, { label: "Faux Suede", value: "faux_suede", sortOrder: 3 }, { label: "Recycled Polyester", value: "recycled_poly", sortOrder: 4 }, { label: "Boucle", value: "boucle", sortOrder: 5 }] },
      { label: "Width (cm)", type: "text", isRequired: true, helpText: "Finished width measurement.", placeholder: "e.g. 120", sortOrder: 1, choices: [] },
      { label: "Drop / length (cm)", type: "text", isRequired: true, helpText: "Finished drop or length measurement.", placeholder: "e.g. 200", sortOrder: 2, choices: [] },
      { label: "Colour scheme", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select…", sortOrder: 3, choices: [{ label: "Neutral – cream, linen, stone", value: "neutral", sortOrder: 0 }, { label: "Monochrome – black & white", value: "mono", sortOrder: 1 }, { label: "Earth tones – terracotta, rust", value: "earth", sortOrder: 2 }, { label: "Coastal – navy, sand, white", value: "coastal", sortOrder: 3 }, { label: "Jewel tones – emerald, sapphire", value: "jewel", sortOrder: 4 }, { label: "Custom – see notes", value: "custom", sortOrder: 5 }] },
      { label: "Pattern / design notes", type: "textarea", isRequired: false, helpText: "", placeholder: "Any specific pattern, repeat size, or custom design requirements…", sortOrder: 4, choices: [] },
    ],
  },
  {
    id: "art-print-framing", icon: "🖼", name: "Art Print & Framing", desc: "Print size, paper type, frame colour, and mounting options for wall art.", accent: "#4b5563",
    preview: ["Dropdown · Print size", "Dropdown · Paper type", "Dropdown · Frame colour", "Dropdown · Mounting"],
    fields: [
      { label: "Print size", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select size…", sortOrder: 0, choices: [{ label: "A4 (21×29.7cm)", value: "a4", sortOrder: 0 }, { label: "A3 (29.7×42cm)", value: "a3", sortOrder: 1 }, { label: "A2 (42×59.4cm)", value: "a2", sortOrder: 2 }, { label: "A1 (59.4×84.1cm)", value: "a1", sortOrder: 3 }, { label: "50×70cm", value: "50x70", sortOrder: 4 }, { label: "70×100cm", value: "70x100", sortOrder: 5 }] },
      { label: "Paper type", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select paper…", sortOrder: 1, choices: [{ label: "Matte – 200gsm", value: "matte", sortOrder: 0 }, { label: "Satin – 250gsm", value: "satin", sortOrder: 1 }, { label: "Gloss – 250gsm", value: "gloss", sortOrder: 2 }, { label: "Fine Art Cotton – 310gsm", value: "fine_art", sortOrder: 3 }, { label: "Canvas (unframed)", value: "canvas", sortOrder: 4 }] },
      { label: "Frame colour", type: "color", isRequired: false, helpText: "Select a frame colour or leave blank for unframed.", placeholder: "", sortOrder: 2, choices: [{ label: "No frame", value: "none", colorHex: "#f3f4f6", sortOrder: 0 }, { label: "Black", value: "black", colorHex: "#111827", sortOrder: 1 }, { label: "White", value: "white", colorHex: "#f9fafb", sortOrder: 2 }, { label: "Natural Oak", value: "oak", colorHex: "#c8a97e", sortOrder: 3 }, { label: "Walnut", value: "walnut", colorHex: "#6b3f2a", sortOrder: 4 }, { label: "Gold", value: "gold", colorHex: "#f59e0b", sortOrder: 5 }] },
      { label: "Mounting", type: "dropdown", isRequired: false, helpText: "", placeholder: "Select…", sortOrder: 3, choices: [{ label: "Rolled (tube)", value: "rolled", sortOrder: 0 }, { label: "Mounted on board", value: "mounted", sortOrder: 1 }, { label: "Ready to hang (framed)", value: "framed", sortOrder: 2 }] },
    ],
  },
  {
    id: "sports-uniform", icon: "🏅", name: "Sports Uniform", desc: "Jersey number, player name, size, and team colour for custom sports kit.", accent: "#dc2626",
    preview: ["Text · Player name", "Text · Jersey number", "Dropdown · Size", "Color Swatch · Team colour"],
    fields: [
      { label: "Player name", type: "text", isRequired: true, helpText: "Name to be printed on the back. Max 20 characters.", placeholder: "e.g. Johnson", sortOrder: 0, choices: [] },
      { label: "Jersey number", type: "text", isRequired: true, helpText: "1–99. Must be unique within your team order.", placeholder: "e.g. 10", sortOrder: 1, choices: [] },
      { label: "Size", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select size…", sortOrder: 2, choices: [{ label: "YS – Youth Small", value: "ys", sortOrder: 0 }, { label: "YM – Youth Medium", value: "ym", sortOrder: 1 }, { label: "YL – Youth Large", value: "yl", sortOrder: 2 }, { label: "S – Adult Small", value: "s", sortOrder: 3 }, { label: "M – Adult Medium", value: "m", sortOrder: 4 }, { label: "L – Adult Large", value: "l", sortOrder: 5 }, { label: "XL – Adult XL", value: "xl", sortOrder: 6 }, { label: "2XL – Adult XXL", value: "xxl", sortOrder: 7 }] },
      { label: "Team colour", type: "color", isRequired: true, helpText: "", placeholder: "", sortOrder: 3, choices: [{ label: "Black", value: "black", colorHex: "#111827", sortOrder: 0 }, { label: "Navy", value: "navy", colorHex: "#1e3a5f", sortOrder: 1 }, { label: "Royal Blue", value: "royal", colorHex: "#1d4ed8", sortOrder: 2 }, { label: "Red", value: "red", colorHex: "#dc2626", sortOrder: 3 }, { label: "Green", value: "green", colorHex: "#16a34a", sortOrder: 4 }, { label: "Purple", value: "purple", colorHex: "#7c3aed", sortOrder: 5 }, { label: "White", value: "white", colorHex: "#f9fafb", sortOrder: 6 }, { label: "Yellow", value: "yellow", colorHex: "#ca8a04", sortOrder: 7 }] },
      { label: "Print style", type: "dropdown", isRequired: false, helpText: "", placeholder: "Select print style…", sortOrder: 4, choices: [{ label: "Screen print", value: "screen", sortOrder: 0 }, { label: "Sublimation", value: "sublimation", sortOrder: 1 }, { label: "Tackle twill", value: "twill", sortOrder: 2 }, { label: "Heat transfer", value: "heat", sortOrder: 3 }] },
    ],
  },
  {
    id: "stationery", icon: "✉️", name: "Custom Stationery", desc: "Paper stock, print colour, quantity, and personalisation for cards and invites.", accent: "#92400e",
    preview: ["Dropdown · Paper stock", "Dropdown · Print colour", "Dropdown · Quantity", "Text · Personalisation text"],
    fields: [
      { label: "Paper stock", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select paper…", sortOrder: 0, choices: [{ label: "Standard – 350gsm silk", value: "silk", sortOrder: 0 }, { label: "Premium – 400gsm uncoated", value: "uncoated", sortOrder: 1 }, { label: "Luxury – 600gsm cotton", value: "cotton", sortOrder: 2 }, { label: "Recycled – 350gsm kraft", value: "kraft", sortOrder: 3 }, { label: "Vellum (translucent)", value: "vellum", sortOrder: 4 }] },
      { label: "Print style", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select style…", sortOrder: 1, choices: [{ label: "Digital full colour", value: "digital", sortOrder: 0 }, { label: "Foil – Gold", value: "foil_gold", sortOrder: 1 }, { label: "Foil – Silver", value: "foil_silver", sortOrder: 2 }, { label: "Foil – Rose Gold", value: "foil_rose", sortOrder: 3 }, { label: "Letterpress", value: "letterpress", sortOrder: 4 }, { label: "Embossed / Debossed", value: "emboss", sortOrder: 5 }] },
      { label: "Quantity", type: "dropdown", isRequired: true, helpText: "", placeholder: "Select quantity…", sortOrder: 2, choices: [{ label: "25 cards", value: "25", sortOrder: 0 }, { label: "50 cards", value: "50", sortOrder: 1 }, { label: "100 cards", value: "100", sortOrder: 2 }, { label: "200 cards", value: "200", sortOrder: 3 }, { label: "500 cards", value: "500", sortOrder: 4 }] },
      { label: "Guest/recipient name", type: "toggle", isRequired: false, helpText: "Toggle on if you want each card personalised with the recipient's name.", placeholder: "", sortOrder: 3, choices: [] },
      { label: "Text to print", type: "textarea", isRequired: true, helpText: "Enter the exact wording to appear on the stationery.", placeholder: "e.g. You are cordially invited…", sortOrder: 4, choices: [] },
      { label: "Design upload", type: "file_upload", isRequired: false, helpText: "Optional — upload your own artwork, logo, or design file.", placeholder: "", sortOrder: 5, configJson: JSON.stringify({ accept: ".pdf,.ai,.eps,.svg,.png,.jpg", maxMb: 50 }), choices: [] },
    ],
  },
];

const CATEGORIES = [
  { label: "All templates", value: "all" },
  { label: "Personalisation", value: "personal" },
  { label: "Apparel & Fashion", value: "apparel" },
  { label: "Corporate", value: "corporate" },
  { label: "Food & Gifting", value: "food" },
  { label: "Home & Decor", value: "home" },
  { label: "Subscription", value: "subscription" },
];

const TEMPLATE_CATEGORIES = {
  "gift-box": "personal", "engraving": "personal", "personalized-text": "personal",
  "pet-accessories": "personal", "ring-jewelry": "personal", "stationery": "personal",
  "event-catering": "corporate", "corporate-order": "corporate",
  "file-upload": "apparel", "custom-apparel": "apparel", "size-color": "apparel",
  "tech-accessories": "apparel", "made-to-order": "apparel", "size-chart": "apparel",
  "hair-extensions": "apparel", "sports-uniform": "apparel",
  "bundle": "subscription", "subscription-box": "subscription",
  "custom-cake": "food", "home-decor": "home", "art-print-framing": "home",
};

export async function loader({ request }) {
  await requireAdmin(request);
  return { templateCount: TEMPLATES.length };
}

export async function action({ request }) {
  await requireAdmin(request);
  const formData = await request.formData();
  const templateId = formData.get("templateId");
  const tpl = TEMPLATES.find((t) => t.id === templateId);
  if (!tpl) return { ok: false, error: "Template not found" };

  const optionSet = await prisma.optionSet.create({
    data: {
      name: tpl.name,
      status: "active",
      fields: {
        create: tpl.fields.map((f) => ({
          label: f.label,
          type: f.type,
          isRequired: !!f.isRequired,
          helpText: f.helpText || null,
          placeholder: f.placeholder || null,
          sortOrder: f.sortOrder,
          allowMultiple: !!f.allowMultiple,
          minSelect: f.minSelect || null,
          configJson: f.configJson || null,
          choices: {
            create: (f.choices || []).map((c) => ({
              label: c.label,
              value: c.value,
              colorHex: c.colorHex || null,
              imageUrl: c.imageUrl || null,
              priceValue: c.priceValue || 0,
              sortOrder: c.sortOrder,
            })),
          },
        })),
      },
    },
  });

  return { ok: true, optionSetId: optionSet.id };
}

function TemplateCard({ template }) {
  const fetcher = useFetcher();
  const isLoading = fetcher.state !== "idle";
  const created = fetcher.data?.ok && fetcher.data?.optionSetId;

  if (created) {
    return (
      <Box background="bg-surface-success" borderRadius="300" padding="400" borderWidth="025" borderColor="border-success">
        <BlockStack gap="300" inlineAlign="center">
          <Text variant="heading2xl">✅</Text>
          <Text variant="headingSm" tone="success" fontWeight="bold">Option set created!</Text>
          <Text variant="bodySm" alignment="center">
            <strong>{template.name}</strong> has been added to your option sets and is ready to customise.
          </Text>
          <Button url={`/app/option-sets?id=${fetcher.data.optionSetId}`} variant="primary" fullWidth>
            Edit Option Set →
          </Button>
          <Button variant="plain" size="slim" onClick={() => fetcher.submit(null)}>Use another copy</Button>
        </BlockStack>
      </Box>
    );
  }

  return (
    <div style={{ background: "#fff", border: "1px solid #e1e3e5", borderRadius: 12, padding: 20, display: "flex", flexDirection: "column", height: "100%" }}>
      <InlineStack gap="300" blockAlign="start" wrap={false}>
        <div style={{ width: 44, height: 44, borderRadius: 10, background: template.accent + "18", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, flexShrink: 0 }}>
          {template.icon}
        </div>
        <BlockStack gap="200">
          <Text variant="headingSm" fontWeight="semibold">{template.name}</Text>
          <Text variant="bodySm" tone="subdued">{template.desc}</Text>
          <BlockStack gap="050">
            {template.preview.map((field) => (
              <InlineStack key={field} gap="200" blockAlign="center">
                <div style={{ width: 5, height: 5, borderRadius: "50%", background: template.accent, flexShrink: 0 }} />
                <Text variant="bodySm" tone="subdued">{field}</Text>
              </InlineStack>
            ))}
          </BlockStack>
        </BlockStack>
      </InlineStack>

      <div style={{ marginTop: "auto", paddingTop: 16, borderTop: "1px solid #f1f2f4" }}>
        {fetcher.data?.error && <Text variant="bodySm" tone="critical">{fetcher.data.error}</Text>}
        <fetcher.Form method="post">
          <input type="hidden" name="templateId" value={template.id} />
          <button
            type="submit"
            disabled={isLoading}
            style={{
              width: "100%", padding: 9, borderRadius: 6,
              border: `1px solid ${template.accent}`,
              background: isLoading ? "#f3f4f6" : template.accent + "12",
              color: isLoading ? "#8c9196" : template.accent,
              fontSize: 12, fontWeight: 600,
              cursor: isLoading ? "not-allowed" : "pointer",
            }}
          >
            {isLoading ? "Creating…" : "Use Template →"}
          </button>
        </fetcher.Form>
      </div>
    </div>
  );
}

export default function TemplatesPage() {
  const [activeCategory, setActiveCategory] = useState("all");

  const visible = activeCategory === "all"
    ? TEMPLATES
    : TEMPLATES.filter((t) => TEMPLATE_CATEGORIES[t.id] === activeCategory);

  return (
    <Page
      title="Templates"
      subtitle={`${TEMPLATES.length} pre-built option sets — click "Use Template" to create one instantly and customise it in the builder.`}
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">

            {/* Category filter pills */}
            <InlineStack gap="200" wrap>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setActiveCategory(cat.value)}
                  style={{
                    padding: "6px 16px", borderRadius: 20,
                    border: `1px solid ${activeCategory === cat.value ? "#008060" : "#e1e3e5"}`,
                    background: activeCategory === cat.value ? "#008060" : "#fff",
                    color: activeCategory === cat.value ? "#fff" : "#374151",
                    fontSize: 13, fontWeight: 600, cursor: "pointer",
                  }}
                >
                  {cat.label}
                </button>
              ))}
            </InlineStack>

            {/* Template grid */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 16 }}>
              {visible.map((template) => (
                <TemplateCard key={template.id} template={template} />
              ))}
            </div>

            {/* Build from scratch CTA */}
            <Card>
              <InlineStack align="space-between" blockAlign="center" gap="400" wrap>
                <InlineStack gap="300" blockAlign="center">
                  <Box padding="300" background="bg-surface-secondary" borderRadius="200">
                    <Text variant="headingLg">🛠</Text>
                  </Box>
                  <BlockStack gap="100">
                    <Text variant="headingSm" fontWeight="semibold">Build a custom option set instead</Text>
                    <Text variant="bodySm" tone="subdued">
                      Use the Option Set Builder to create exactly what your products need — text fields, image swatches, colour pickers, file uploads, and more.
                    </Text>
                  </BlockStack>
                </InlineStack>
                <Button url="/app/option-sets" variant="primary">Open Builder →</Button>
              </InlineStack>
            </Card>

          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
