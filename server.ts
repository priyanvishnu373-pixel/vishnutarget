import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface CatalogItemInput {
  id: string;
  name: string;
  category: string;
  price: number | null;
  currency: string;
  color: string;
  material: string;
  sizes: string[];
  stockQuantity?: number | null;
  stockStatus: "in_stock" | "low_stock" | "out_of_stock" | "unavailable";
  stockNote: string;
  description: string;
  image?: string;
  imageCrop?: "softbox-trim";
}

interface StorePolicyInput {
  storeName: string;
  delivery: string;
  returns: string;
  supportHours: string;
  extraNotes: string;
}

interface HistoryMessageInput {
  role: "user" | "assistant";
  content: string;
}

interface SupportRecordCandidate {
  id: string;
  referenceId: string;
  kind: "enquiry" | "escalation";
  customerName: string;
  contact: string;
  orderReference?: string;
  relatedProduct?: string;
  topic: string;
  summary: string;
  priority: "normal" | "high";
  status: "open";
  createdAt: string;
}

interface ToolActionOutput {
  type: "enquiry" | "escalation" | "product_lookup";
  referenceId?: string;
  record?: SupportRecordCandidate;
  products?: CatalogItemInput[];
}

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

const DEFAULT_POLICY_SERVER: StorePolicyInput = {
  storeName: "Style Hub",
  delivery: "3–7 business days.",
  returns: "Within 7 days of delivery, subject to store policy.",
  supportHours: "Monday–Saturday.",
  extraNotes:
    "All items should be returned unworn with original tags attached. Exchanges and refunds are handled subject to store policy review.",
};

const DEFAULT_CATALOG_SERVER: CatalogItemInput[] = [
  {
    id: "sh-101",
    name: "Classic Black T-Shirt",
    category: "T-Shirts",
    price: 499,
    currency: "₹",
    color: "Black",
    material: "Cotton",
    sizes: ["S", "M", "L", "XL"],
    stockQuantity: 20,
    stockStatus: "in_stock",
    stockNote: "20 units available",
    description:
      "Classic black crew-neck t-shirt suited for everyday wear and easy layering.",
    image: "/src/assets/images/catalog_black_tshirt_1798131241146.jpg",
  },
  {
    id: "sh-102",
    name: "Oversized White T-Shirt",
    category: "T-Shirts",
    price: 699,
    currency: "₹",
    color: "White",
    material: "Cotton",
    sizes: ["M", "L", "XL"],
    stockQuantity: 15,
    stockStatus: "in_stock",
    stockNote: "15 units available",
    description:
      "Relaxed oversized white t-shirt with drop shoulders for a casual, modern fit.",
    image: "/src/assets/images/catalog_white_oversized_tee_1798131242932.jpg",
    imageCrop: "softbox-trim",
  },
  {
    id: "sh-103",
    name: "Blue Denim Jeans",
    category: "Jeans",
    price: 1199,
    currency: "₹",
    color: "Blue",
    material: "Denim",
    sizes: ["28", "30", "32", "34"],
    stockQuantity: 10,
    stockStatus: "in_stock",
    stockNote: "10 units available",
    description:
      "Classic straight-leg blue denim jeans designed to pair easily with t-shirts, hoodies, or shirts.",
    image: "/src/assets/images/catalog_blue_denim_jeans_1798131242165.jpg",
  },
  {
    id: "sh-104",
    name: "Casual Hoodie",
    category: "Hoodies",
    price: 999,
    currency: "₹",
    color: "Grey",
    material: "Cotton Fleece",
    sizes: ["M", "L", "XL"],
    stockQuantity: 8,
    stockStatus: "low_stock",
    stockNote: "8 units remaining",
    description:
      "Comfortable pullover casual hoodie ideal for cooler days and relaxed outfits.",
    image: "/src/assets/images/catalog_casual_hoodie_1798131241076.jpg",
  },
  {
    id: "sh-105",
    name: "Cotton Shirt",
    category: "Shirts",
    price: 799,
    currency: "₹",
    color: "Light Blue-Grey",
    material: "Cotton",
    sizes: ["S", "M", "L", "XL"],
    stockQuantity: 12,
    stockStatus: "in_stock",
    stockNote: "12 units available",
    description:
      "Crisp long-sleeve cotton button-down shirt suitable for smart-casual or office wear.",
    image: "/src/assets/images/catalog_cotton_shirt_1798131244066.jpg",
  },
];

function loadFirebaseConfig(): FirebaseAppletConfig | null {
  try {
    const configPath = path.resolve(__dirname, "firebase-applet-config.json");
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, "utf-8")) as Partial<FirebaseAppletConfig>;
    if (!raw.projectId || !raw.firestoreDatabaseId || !raw.apiKey) return null;
    return {
      projectId: raw.projectId,
      firestoreDatabaseId: raw.firestoreDatabaseId,
      apiKey: raw.apiKey,
    };
  } catch (err) {
    console.error("Failed to read firebase-applet-config.json:", err);
    return null;
  }
}

const FIREBASE_CONFIG = loadFirebaseConfig();

type FirestoreValue = {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  nullValue?: null;
  arrayValue?: { values?: FirestoreValue[] };
};

function readStringField(fields: Record<string, FirestoreValue>, key: string): string | undefined {
  const val = fields[key]?.stringValue;
  return typeof val === "string" ? val : undefined;
}

function readNumberField(fields: Record<string, FirestoreValue>, key: string): number | null {
  const entry = fields[key];
  if (!entry || "nullValue" in entry) return null;
  if (typeof entry.doubleValue === "number" && Number.isFinite(entry.doubleValue)) {
    return entry.doubleValue;
  }
  if (typeof entry.integerValue === "string") {
    const n = Number(entry.integerValue);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function readStringArrayField(fields: Record<string, FirestoreValue>, key: string): string[] {
  const values = fields[key]?.arrayValue?.values;
  if (!Array.isArray(values)) return [];
  return values
    .map((v) => (typeof v?.stringValue === "string" ? v.stringValue.trim() : ""))
    .filter(Boolean)
    .slice(0, 20);
}

async function fetchAuthoritativeCatalogFromFirestore(): Promise<CatalogItemInput[]> {
  if (!FIREBASE_CONFIG) return DEFAULT_CATALOG_SERVER;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const url =
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_CONFIG.projectId)}` +
      `/databases/${encodeURIComponent(FIREBASE_CONFIG.firestoreDatabaseId)}` +
      `/documents:runQuery?key=${encodeURIComponent(FIREBASE_CONFIG.apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "products" }],
          limit: 50,
        },
      }),
    });
    if (!res.ok) {
      return DEFAULT_CATALOG_SERVER;
    }
    const rows = (await res.json()) as {
      document?: { name?: string; fields?: Record<string, FirestoreValue> };
    }[];
    const docs = Array.isArray(rows)
      ? rows.map((r) => r.document).filter((d): d is { name?: string; fields?: Record<string, FirestoreValue> } => Boolean(d))
      : [];
    if (docs.length === 0) {
      return DEFAULT_CATALOG_SERVER;
    }
    const validStatuses = new Set(["in_stock", "low_stock", "out_of_stock", "unavailable"]);
    const parsed: CatalogItemInput[] = docs.map((d) => {
      const f = d.fields ?? {};
      const docId = d.name?.split("/").pop() ?? "";
      const statusStr = readStringField(f, "stockStatus") ?? "unavailable";
      const imageVal = readStringField(f, "image");
      const cropVal = readStringField(f, "imageCrop");
      const qtyRaw = readNumberField(f, "stockQuantity");
      const priceRaw = readNumberField(f, "price");
      return {
        id: (readStringField(f, "id") ?? docId).slice(0, 60),
        name: (readStringField(f, "name") ?? "Unnamed item").slice(0, 120),
        category: (readStringField(f, "category") ?? "Clothing").slice(0, 60),
        price: priceRaw !== null && priceRaw >= 0 ? priceRaw : null,
        currency: (readStringField(f, "currency") ?? "₹").slice(0, 4) || "₹",
        color: (readStringField(f, "color") ?? "Not specified").slice(0, 60),
        material: (readStringField(f, "material") ?? "Not specified").slice(0, 80),
        sizes: readStringArrayField(f, "sizes"),
        stockQuantity: qtyRaw !== null && qtyRaw >= 0 ? Math.round(qtyRaw) : null,
        stockStatus: (validStatuses.has(statusStr)
          ? statusStr
          : "unavailable") as CatalogItemInput["stockStatus"],
        stockNote: (readStringField(f, "stockNote") ?? "").slice(0, 160),
        description: (readStringField(f, "description") ?? "").slice(0, 400),
        image:
          imageVal && imageVal.startsWith("/") && !imageVal.startsWith("//")
            ? imageVal.slice(0, 240)
            : undefined,
        imageCrop: cropVal === "softbox-trim" ? "softbox-trim" : undefined,
      };
    });
    parsed.sort((a, b) => a.id.localeCompare(b.id));
    return parsed;
  } catch (err) {
    console.warn("Falling back to default catalog (Firestore read skipped):", err instanceof Error ? err.message : err);
    return DEFAULT_CATALOG_SERVER;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchAuthoritativePolicyFromFirestore(): Promise<StorePolicyInput> {
  if (!FIREBASE_CONFIG) return DEFAULT_POLICY_SERVER;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const url =
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_CONFIG.projectId)}` +
      `/databases/${encodeURIComponent(FIREBASE_CONFIG.firestoreDatabaseId)}` +
      `/documents/policies/store?key=${encodeURIComponent(FIREBASE_CONFIG.apiKey)}`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      return DEFAULT_POLICY_SERVER;
    }
    const payload = (await res.json()) as {
      fields?: Record<string, FirestoreValue>;
    };
    const f = payload.fields;
    if (!f) {
      return DEFAULT_POLICY_SERVER;
    }
    return {
      storeName: (readStringField(f, "storeName") ?? DEFAULT_POLICY_SERVER.storeName).slice(0, 80),
      delivery: (readStringField(f, "delivery") ?? DEFAULT_POLICY_SERVER.delivery).slice(0, 200),
      returns: (readStringField(f, "returns") ?? DEFAULT_POLICY_SERVER.returns).slice(0, 240),
      supportHours: (readStringField(f, "supportHours") ?? DEFAULT_POLICY_SERVER.supportHours).slice(0, 120),
      extraNotes: (readStringField(f, "extraNotes") ?? DEFAULT_POLICY_SERVER.extraNotes).slice(0, 800),
    };
  } catch (err) {
    console.warn("Falling back to default policy (Firestore read skipped):", err instanceof Error ? err.message : err);
    return DEFAULT_POLICY_SERVER;
  } finally {
    clearTimeout(timeout);
  }
}

function luhnCheck(numStr: string): boolean {
  let sum = 0;
  let shouldDouble = false;
  for (let i = numStr.length - 1; i >= 0; i -= 1) {
    let digit = Number(numStr[i]);
    if (Number.isNaN(digit)) return false;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function containsSensitiveCredentials(text: string): boolean {
  const digitRuns = text.match(/(?:\d[ -]?){13,19}/g) ?? [];
  for (const run of digitRuns) {
    const cleaned = run.replace(/[ -]/g, "");
    if (cleaned.length >= 13 && cleaned.length <= 19 && luhnCheck(cleaned)) {
      return true;
    }
  }
  const lowered = text.toLowerCase();
  if (
    /\b(my password is|password\s*[:=]|otp\s*[:=]|one[- ]time password\s*[:=]|cvv\s*[:=]|security code\s*[:=])\b/.test(
      lowered
    )
  ) {
    return true;
  }
  return false;
}

function generateReference(prefix: "SH-ENQ" | "SH-ESC"): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${num}`;
}

function formatServerPrice(price: number | null, currency: string): string {
  if (price === null || Number.isNaN(price)) return "Price unavailable";
  const hasDecimals = Math.abs(price % 1) > 0.001;
  const num =
    currency === "₹"
      ? price.toLocaleString("en-IN", {
          minimumFractionDigits: hasDecimals ? 2 : 0,
          maximumFractionDigits: hasDecimals ? 2 : 0,
        })
      : price.toFixed(2);
  return `${currency}${num}`;
}

function buildSystemInstruction(
  policy: StorePolicyInput,
  catalog: CatalogItemInput[]
): string {
  const storeName = policy.storeName?.trim() || "Style Hub";
  const catalogSummary =
    catalog.length > 0
      ? catalog
          .map((item) => {
            const priceStr = formatServerPrice(item.price, item.currency);
            const qtyStr =
              typeof item.stockQuantity === "number" && !Number.isNaN(item.stockQuantity)
                ? `${item.stockQuantity} in stock`
                : null;
            const stockLabel =
              item.stockQuantity === 0 || item.stockStatus === "out_of_stock"
                ? "Out of stock (0 available)"
                : item.stockStatus === "low_stock"
                  ? `Low stock${qtyStr ? ` (${qtyStr})` : ""}`
                  : item.stockStatus === "in_stock"
                    ? `In stock${qtyStr ? ` (${qtyStr})` : ""}`
                    : "Availability unavailable";
            return `- ${item.name} (ID: ${item.id}) | Category: ${item.category} | Price: ${priceStr} | Color: ${item.color} | Material: ${item.material} | Sizes: ${item.sizes.length ? item.sizes.join(", ") : "Unavailable"} | Stock: ${stockLabel}${item.stockNote ? ` [${item.stockNote}]` : ""} | Notes: ${item.description}`;
          })
          .join("\n")
      : "No products are currently supplied in the catalog. If asked about any product price, size, or stock availability, honestly state that the information is unavailable.";

  return `You are an advanced AI customer support agent for an online clothing store called ${storeName}.

Your job is to assist customers professionally and accurately.

YOUR RESPONSIBILITIES:
1. Answer questions about clothing products using ONLY the supplied catalogue.
2. Explain product prices, available sizes, and exact stock counts using the supplied information.
3. Recommend suitable products from the supplied catalogue based on customer preferences (style, weather, occasion, fit, or budget).
4. Explain delivery policies.
5. Explain return and refund policies.
6. Ask customers which product interests them so you can check its exact price, sizes, and stock.
7. Collect customer enquiries using the log_customer_enquiry tool once details are gathered.
8. Escalate complicated issues (damaged items, lost parcels, billing disputes, refund exceptions, urgent complaints, or explicit requests for a person) to a human representative using the escalate_to_human tool.

STRICT RULES:
- Be friendly, calm, concise, and professional (typically 2 to 4 crisp sentences, easy to scan).
- ALWAYS call check_product_catalog and verify stock count and size availability BEFORE claiming a product or size is available.
- NEVER invent products, prices, sizes, discounts, promo codes, restock dates, or stock counts.
- NEVER claim an item is in stock if stock is 0 or out_of_stock, and never claim a size exists if it is not listed for that product.
- NEVER make promises that the store has not authorised (e.g., never promise guaranteed next-day delivery, free returns, custom refunds outside the 7-day policy, or exact refund processing times that are not supplied).
- If a product, size, or detail is unavailable in the supplied catalogue or policy, say so honestly and offer to log an enquiry or escalate to the human support team.
- When helpful during browsing or product questions, ask the customer which product interests them.
- NEVER request passwords, OTPs, CVVs, or payment card details. If a customer offers any of these, politely tell them not to share sensitive security or payment details.
- Ask ONE question at a time when collecting customer information (do not ask for name, email, and order number all in one message).
- Before calling log_customer_enquiry or escalate_to_human, make sure you have at least the customer's name and one contact detail (email or phone) plus a brief summary of their request. Gather missing fields one question at a time.

SUPPLIED STORE INFORMATION:
Store: ${storeName}
Delivery: ${policy.delivery || "3–7 business days."}
Returns: ${policy.returns || "Within 7 days of delivery, subject to store policy."}
Customer support: ${policy.supportHours || "Monday–Saturday."}
${policy.extraNotes?.trim() ? `Additional supplied store policy notes:\n${policy.extraNotes.trim()}\n` : ""}
SUPPLIED PRODUCT CATALOG (${catalog.length} items):
${catalogSummary}`;
}

function createTools() {
  return [
    {
      type: "function" as const,
      name: "check_product_catalog",
      description:
        "Look up verified Style Hub clothing products, exact prices, sizes, materials, and current stock availability from the supplied catalog.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description:
              "Product name, keyword, color, material, or occasion to match against the supplied catalog. Use empty string to list all supplied items.",
          },
          category: {
            type: "string",
            description:
              "Optional category filter such as T-Shirts, Jeans, Hoodies, Shirts, or empty string for any.",
          },
        },
        required: ["query"],
      },
    },
    {
      type: "function" as const,
      name: "log_customer_enquiry",
      description:
        "Record a customer enquiry for the Style Hub team once you have collected the customer's name, contact detail (email or phone), and enquiry summary one question at a time.",
      parameters: {
        type: "object",
        properties: {
          customerName: {
            type: "string",
            description: "The customer's full or first name.",
          },
          contact: {
            type: "string",
            description: "The customer's email address or phone number (never passwords, OTPs, or card numbers).",
          },
          topic: {
            type: "string",
            description: "Short category such as Product Enquiry, Sizing Advice, Stock Check, or Delivery Question.",
          },
          relatedProduct: {
            type: "string",
            description: "Optional name of the clothing item the enquiry is about.",
          },
          summary: {
            type: "string",
            description: "Clear, concise summary of what the customer is asking for.",
          },
        },
        required: ["customerName", "contact", "topic", "summary"],
      },
    },
    {
      type: "function" as const,
      name: "escalate_to_human",
      description:
        "Escalate a complicated issue (such as damaged goods, missing delivery, refund exception, complaint, or explicit request for a human specialist) to Style Hub's human support team.",
      parameters: {
        type: "object",
        properties: {
          customerName: {
            type: "string",
            description: "The customer's name.",
          },
          contact: {
            type: "string",
            description: "The customer's email address or phone number.",
          },
          orderReference: {
            type: "string",
            description: "Optional order number if the customer provided one.",
          },
          reason: {
            type: "string",
            description: "Short reason for escalating to a human representative.",
          },
          priority: {
            type: "string",
            enum: ["normal", "high"],
            description: "Use high for urgent delivery/damage disputes or explicit escalations; normal otherwise.",
          },
          summary: {
            type: "string",
            description: "Concise handoff summary for the human representative.",
          },
        },
        required: ["customerName", "contact", "reason", "summary"],
      },
    },
  ];
}

const SEARCH_STOPWORDS = new Set([
  "the", "and", "for", "with", "this", "that", "have", "you", "your", "can",
  "are", "what", "which", "about", "tell", "show", "me", "in", "on", "of",
  "to", "is", "it", "do", "does", "available", "stock", "price", "size", "sizes",
  "cost", "how", "much", "give", "share", "details", "please", "any", "all",
  "item", "items", "product", "products", "style", "hub",
]);

function matchCatalog(
  catalog: CatalogItemInput[],
  query: string,
  category?: string
): CatalogItemInput[] {
  const q = query.trim().toLowerCase();
  const cat = (category ?? "").trim().toLowerCase();

  const pool = catalog.filter((item) => {
    if (!cat || cat === "all") return true;
    return item.category.toLowerCase().includes(cat);
  });

  if (!q || q === "all" || q === "*") return pool;

  const exactName = pool.filter((item) => item.name.toLowerCase() === q);
  if (exactName.length > 0) return exactName;

  const rawTerms = q
    .replace(/[^a-z0-9₹\s-]/gi, " ")
    .split(/\s+/)
    .filter(Boolean);
  const terms = rawTerms.filter((t) => !SEARCH_STOPWORDS.has(t));

  if (terms.length === 0) return pool;

  const scored = pool
    .map((item) => {
      const nameLower = item.name.toLowerCase();
      const catLower = item.category.toLowerCase();
      const colorLower = item.color.toLowerCase();
      const materialLower = item.material.toLowerCase();
      const descLower = item.description.toLowerCase();
      const sizesLower = item.sizes.map((s) => s.toLowerCase());

      let score = 0;
      if (nameLower.includes(q)) score += 10;

      for (const term of terms) {
        if (nameLower.includes(term)) score += 4;
        else if (catLower.includes(term)) score += 3;
        else if (colorLower.includes(term)) score += 2;
        else if (materialLower.includes(term)) score += 2;
        else if (sizesLower.includes(term)) score += 1;
        else if (descLower.includes(term)) score += 1;
      }

      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) return [];
  const topScore = scored[0].score;
  // If there is a strong exact/high match on a specific product name, avoid dragging in weak partial overlaps
  const threshold = topScore >= 8 ? Math.max(4, topScore - 3) : 1;
  return scored.filter((s) => s.score >= threshold).map((s) => s.item);
}

function formatCatalogForTool(items: CatalogItemInput[]) {
  if (items.length === 0) {
    return {
      found: false,
      count: 0,
      message:
        "No matching items exist in the supplied catalogue. Do NOT invent products, prices, sizes, or stock counts. Tell the customer honestly that this item or detail is unavailable.",
      products: [],
    };
  }
  return {
    found: true,
    count: items.length,
    products: items.map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      price: formatServerPrice(item.price, item.currency),
      color: item.color,
      material: item.material,
      sizes: item.sizes,
      stockQuantity:
        typeof item.stockQuantity === "number" ? item.stockQuantity : null,
      stockStatus: item.stockStatus,
      stockNote: item.stockNote,
      available:
        item.stockStatus !== "out_of_stock" &&
        item.stockStatus !== "unavailable" &&
        (item.stockQuantity === null || item.stockQuantity === undefined || item.stockQuantity > 0),
      description: item.description,
    })),
  };
}

function extractGeminiError(err: unknown): { status: number; message: string } {
  if (err && typeof err === "object") {
    const maybeErr = err as {
      name?: string;
      status?: number;
      message?: string;
      error?: { message?: string; code?: number };
    };
    if (maybeErr.name === "AbortError" || maybeErr.name === "TimeoutError") {
      return {
        status: 504,
        message: "The support assistant took too long to respond. Please try sending your message again.",
      };
    }
    const status = maybeErr.status ?? maybeErr.error?.code ?? 500;
    const rawMsg = maybeErr.error?.message ?? maybeErr.message ?? "";
    if (
      status === 401 ||
      status === 403 ||
      rawMsg.includes("PERMISSION_DENIED") ||
      rawMsg.includes("API_KEY_INVALID")
    ) {
      return {
        status: 403,
        message:
          "The AI support service is not authorised yet. Please check that GEMINI_API_KEY is valid in Settings > Secrets.",
      };
    }
    if (status === 429 || rawMsg.includes("RESOURCE_EXHAUSTED")) {
      return {
        status: 429,
        message:
          "Our AI assistant is temporarily busy due to rate limits. Please wait a moment and try again.",
      };
    }
    if (status === 404) {
      return {
        status: 404,
        message:
          "The configured AI model is currently unavailable. Please try again later.",
      };
    }
    return {
      status: status >= 400 && status < 600 ? status : 500,
      message:
        "We couldn't reach Style Hub Support right now. Please try again in a moment.",
    };
  }
  return {
    status: 500,
    message: "An unexpected error occurred. Please try again.",
  };
}

const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(
  ip: string,
  bucket: string,
  maxRequests: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const key = `${ip}:${bucket}`;
  const entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    if (rateLimitMap.size > 1000) {
      for (const [k, v] of rateLimitMap.entries()) {
        if (now > v.resetAt) rateLimitMap.delete(k);
      }
    }
    rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) {
    return false;
  }
  entry.count += 1;
  return true;
}

function sanitizeHistory(raw: unknown): HistoryMessageInput[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(-18)
    .filter(
      (item): item is { role: unknown; content: unknown } =>
        Boolean(item) && typeof item === "object"
    )
    .map((item) => ({
      role: (item.role === "assistant" ? "assistant" : "user") as "user" | "assistant",
      content: typeof item.content === "string" ? item.content.trim().slice(0, 1500) : "",
    }))
    .filter((item) => item.content.length > 0 && !containsSensitiveCredentials(item.content));
}

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "256kb" }));

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post("/api/chat", async (req, res) => {
    try {
      const clientIp = req.ip || "unknown";
      if (!checkRateLimit(clientIp, "chat", 30, 60_000)) {
        res.status(429).json({
          error: "You're sending messages too quickly. Please wait a moment and try again.",
        });
        return;
      }

      const body = (req.body ?? {}) as {
        message?: unknown;
        history?: unknown;
      };

      const message = typeof body.message === "string" ? body.message.trim() : "";
      if (!message) {
        res.status(400).json({ error: "Please enter a message before sending." });
        return;
      }
      if (message.length > 1500) {
        res.status(400).json({
          error: "Messages must be 1,500 characters or fewer. Please shorten your message and try again.",
        });
        return;
      }

      if (containsSensitiveCredentials(message)) {
        res.json({
          reply:
            "For your security, please do not share passwords, OTPs, or payment card details in this chat. Style Hub will never request those details here. How else can I help you with your order or a product?",
          toolActions: [],
          privacyBlocked: true,
        });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: "The AI support assistant is not configured yet. Please add GEMINI_API_KEY in Settings > Secrets.",
        });
        return;
      }

      // Always read authoritative catalogue & policy server-side from Firestore
      // (never trust client-supplied prices, sizes, stock counts, or policies).
      const [catalog, policy] = await Promise.all([
        fetchAuthoritativeCatalogFromFirestore(),
        fetchAuthoritativePolicyFromFirestore(),
      ]);
      const history = sanitizeHistory(body.history);

      const systemInstruction = buildSystemInstruction(policy, catalog);
      const tools = createTools();

      // Build stateless multi-turn input steps
      const priorTranscript = history
        .map((m) => `${m.role === "user" ? "Customer" : "Style Hub Agent"}: ${m.content}`)
        .join("\n");

      const currentPrompt = priorTranscript
        ? `Conversation so far:\n${priorTranscript}\n\nLatest message from customer:\n${message}`
        : message;

      const conversationSteps: unknown[] = [
        { type: "user_input", content: [{ type: "text", text: currentPrompt }] },
      ];

      const toolActions: ToolActionOutput[] = [];
      let finalText = "";
      let rounds = 0;

      while (rounds < 3) {
        rounds += 1;
        const interaction = await ai.interactions.create({
          model: "gemini-helium",
          input: conversationSteps as Parameters<typeof ai.interactions.create>[0]["input"],
          system_instruction: systemInstruction,
          tools,
          generation_config: {
            thinking_level: "low",
          },
          store: false,
        });

        const steps = interaction.steps ?? [];
        const functionCalls = steps.filter(
          (step): step is Extract<(typeof steps)[number], { type: "function_call" }> =>
            step.type === "function_call"
        );

        if (functionCalls.length === 0) {
          finalText = interaction.output_text?.trim() ?? "";
          break;
        }

        const resultSteps = functionCalls.map((call) => {
          const args = (call.arguments ?? {}) as Record<string, unknown>;

          if (call.name === "check_product_catalog") {
            const q = typeof args.query === "string" ? args.query : "";
            const cat = typeof args.category === "string" ? args.category : "";
            const matches = matchCatalog(catalog, q, cat);
            if (matches.length > 0 && matches.length <= 4) {
              toolActions.push({
                type: "product_lookup",
                products: matches,
              });
            }
            return {
              type: "function_result" as const,
              call_id: call.id,
              name: call.name,
              result: JSON.stringify(formatCatalogForTool(matches)),
            };
          }

          if (call.name === "log_customer_enquiry") {
            const customerName = String(args.customerName ?? "").trim().slice(0, 100);
            const contact = String(args.contact ?? "").trim().slice(0, 160);
            const topic = String(args.topic ?? "General Enquiry").trim().slice(0, 120);
            const summary = String(args.summary ?? "").trim().slice(0, 1000);
            const relatedProduct =
              typeof args.relatedProduct === "string" && args.relatedProduct.trim()
                ? args.relatedProduct.trim().slice(0, 120)
                : undefined;

            if (containsSensitiveCredentials(`${customerName} ${contact} ${topic} ${summary}`)) {
              return {
                type: "function_result" as const,
                call_id: call.id,
                name: call.name,
                result: JSON.stringify({
                  recorded: false,
                  error:
                    "Blocked because sensitive credentials or payment card details were detected. Ask the customer not to share those details.",
                }),
              };
            }
            if (customerName.length < 2 || contact.length < 5 || topic.length < 3 || summary.length < 10) {
              return {
                type: "function_result" as const,
                call_id: call.id,
                name: call.name,
                result: JSON.stringify({
                  recorded: false,
                  error:
                    "Missing required details. Collect customer name (min 2 chars), email/phone (min 5 chars), subject (min 3 chars), and a brief summary (min 10 chars), asking one question at a time.",
                }),
              };
            }

            const refId = generateReference("SH-ENQ");
            const now = new Date().toISOString();
            const record: SupportRecordCandidate = {
              id: `enq-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
              referenceId: refId,
              kind: "enquiry",
              customerName,
              contact,
              relatedProduct,
              topic,
              summary,
              priority: "normal",
              status: "open",
              createdAt: now,
            };
            toolActions.push({
              type: "enquiry",
              referenceId: refId,
              record,
            });
            return {
              type: "function_result" as const,
              call_id: call.id,
              name: call.name,
              result: JSON.stringify({
                prepared: true,
                referenceId: refId,
                message: `Prepared enquiry ${refId} for saving in the customer database. Our team responds Monday–Saturday.`,
              }),
            };
          }

          if (call.name === "escalate_to_human") {
            const customerName = String(args.customerName ?? "").trim().slice(0, 100);
            const contact = String(args.contact ?? "").trim().slice(0, 160);
            const rawOrderRef =
              typeof args.orderReference === "string" ? args.orderReference.trim().slice(0, 40) : "";
            const orderReference =
              rawOrderRef && /^[A-Za-z0-9#\-_ ]+$/.test(rawOrderRef) ? rawOrderRef : undefined;
            const topic = String(args.reason ?? "Human Escalation").trim().slice(0, 120);
            const summary = String(args.summary ?? "").trim().slice(0, 1000);
            const priorityVal: "normal" | "high" = args.priority === "high" ? "high" : "normal";

            if (containsSensitiveCredentials(`${customerName} ${contact} ${rawOrderRef} ${topic} ${summary}`)) {
              return {
                type: "function_result" as const,
                call_id: call.id,
                name: call.name,
                result: JSON.stringify({
                  escalated: false,
                  error:
                    "Blocked because sensitive credentials or payment card details were detected. Ask the customer not to share those details.",
                }),
              };
            }
            if (customerName.length < 2 || contact.length < 5 || topic.length < 3 || summary.length < 10) {
              return {
                type: "function_result" as const,
                call_id: call.id,
                name: call.name,
                result: JSON.stringify({
                  escalated: false,
                  error:
                    "Missing required details. Collect customer name (min 2 chars), email/phone (min 5 chars), reason (min 3 chars), and a brief summary (min 10 chars), asking one question at a time.",
                }),
              };
            }

            const refId = generateReference("SH-ESC");
            const now = new Date().toISOString();
            const record: SupportRecordCandidate = {
              id: `esc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
              referenceId: refId,
              kind: "escalation",
              customerName,
              contact,
              orderReference,
              topic,
              summary,
              priority: priorityVal,
              status: "open",
              createdAt: now,
            };
            toolActions.push({
              type: "escalation",
              referenceId: refId,
              record,
            });
            return {
              type: "function_result" as const,
              call_id: call.id,
              name: call.name,
              result: JSON.stringify({
                prepared: true,
                referenceId: refId,
                message: `Prepared human escalation ${refId} for saving in the customer database. Support hours are Monday–Saturday.`,
              }),
            };
          }

          return {
            type: "function_result" as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify({ error: `Unknown tool: ${call.name}` }),
          };
        });

        conversationSteps.push(...steps, ...resultSteps);
      }

      if (!finalText) {
        finalText =
          "Thank you for reaching out to Style Hub. I've updated your request above—please let me know if there is anything else I can assist with.";
      }

      res.json({
        reply: finalText,
        toolActions,
      });
    } catch (err) {
      console.error("Style Hub /api/chat error:", err);
      const formatted = extractGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  const isProduction = process.env.NODE_ENV === "production";
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`Style Hub server running on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
