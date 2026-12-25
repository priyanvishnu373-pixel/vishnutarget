export type StockStatus = "in_stock" | "low_stock" | "out_of_stock" | "unavailable";

export interface Product {
  id: string;
  name: string;
  category: string;
  price: number | null;
  currency: string;
  color: string;
  material: string;
  sizes: string[];
  stockQuantity: number | null;
  stockStatus: StockStatus;
  stockNote: string;
  description: string;
  image?: string;
  imageCrop?: "softbox-trim";
}

export interface StorePolicy {
  storeName: string;
  delivery: string;
  returns: string;
  supportHours: string;
  extraNotes: string;
}

export interface SupportRecord {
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
  status: "open" | "in_review" | "resolved";
  createdAt: string;
}

export interface ToolAction {
  type: "enquiry" | "escalation" | "product_lookup";
  referenceId?: string;
  record?: SupportRecord;
  products?: Product[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  toolActions?: ToolAction[];
  privacyBlocked?: boolean;
  isError?: boolean;
}

export type AppView = "support" | "catalog" | "policies" | "enquiries";
