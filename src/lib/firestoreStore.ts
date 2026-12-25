import type { User } from "firebase/auth";
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { DEFAULT_CATALOG, DEFAULT_POLICY } from "../data/defaultStore";
import type { Product, StorePolicy, SupportRecord } from "../types";
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  db,
  handleFirestoreError,
} from "./firebase";

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === "string") {
    return value;
  }
  return new Date().toISOString();
}

function generateReference(prefix: "SH-ENQ" | "SH-ESC"): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${num}`;
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email === BOOTSTRAPPED_ADMIN_EMAIL) return true;
  try {
    const snap = await getDoc(doc(db, "admins", user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function fetchProducts(): Promise<{
  products: Product[];
  isSeeded: boolean;
}> {
  const path = "products";
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    if (snap.empty) {
      return { products: DEFAULT_CATALOG, isSeeded: false };
    }
    const items: Product[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: typeof data.id === "string" ? data.id : d.id,
        name: String(data.name ?? ""),
        category: String(data.category ?? "Clothing"),
        price: typeof data.price === "number" ? data.price : null,
        currency: typeof data.currency === "string" ? data.currency : "₹",
        color: String(data.color ?? "Not specified"),
        material: String(data.material ?? "Not specified"),
        sizes: Array.isArray(data.sizes)
          ? data.sizes.filter((s): s is string => typeof s === "string")
          : [],
        stockQuantity:
          typeof data.stockQuantity === "number" ? data.stockQuantity : null,
        stockStatus:
          data.stockStatus === "in_stock" ||
          data.stockStatus === "low_stock" ||
          data.stockStatus === "out_of_stock" ||
          data.stockStatus === "unavailable"
            ? data.stockStatus
            : "unavailable",
        stockNote: typeof data.stockNote === "string" ? data.stockNote : "",
        description: typeof data.description === "string" ? data.description : "",
        image: typeof data.image === "string" ? data.image : undefined,
        imageCrop: data.imageCrop === "softbox-trim" ? "softbox-trim" : undefined,
      };
    });
    items.sort((a, b) => a.id.localeCompare(b.id));
    return { products: items, isSeeded: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

function buildProductPayload(product: Product) {
  const payload: Record<string, unknown> = {
    id: product.id.trim().slice(0, 60),
    name: product.name.trim().slice(0, 120),
    category: product.category.trim().slice(0, 60),
    price: product.price === null ? null : Number(product.price),
    currency: (product.currency || "₹").trim().slice(0, 4),
    color: (product.color || "Not specified").trim().slice(0, 60),
    material: (product.material || "Not specified").trim().slice(0, 80),
    sizes: product.sizes.map((s) => s.trim().slice(0, 20)).filter(Boolean).slice(0, 20),
    stockQuantity:
      product.stockQuantity === null || product.stockQuantity === undefined
        ? null
        : Math.max(0, Math.round(product.stockQuantity)),
    stockStatus: product.stockStatus,
    stockNote: (product.stockNote || "").trim().slice(0, 160),
    description: (product.description || "").trim().slice(0, 400),
    updatedAt: serverTimestamp(),
  };
  if (product.image && product.image.startsWith("/") && !product.image.startsWith("//")) {
    payload.image = product.image.slice(0, 240);
  }
  if (product.imageCrop === "softbox-trim") {
    payload.imageCrop = "softbox-trim";
  }
  return payload;
}

export async function seedDefaultCatalog(): Promise<void> {
  const path = "products";
  try {
    const batch = writeBatch(db);
    for (const item of DEFAULT_CATALOG) {
      batch.set(doc(db, path, item.id), {
        ...buildProductPayload(item),
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveProductDoc(product: Product, isNew: boolean): Promise<void> {
  const docPath = `products/${product.id}`;
  try {
    const ref = doc(db, "products", product.id);
    if (isNew) {
      await setDoc(ref, {
        ...buildProductPayload(product),
        createdAt: serverTimestamp(),
      });
    } else {
      const payload = buildProductPayload(product);
      delete payload.id;
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, docPath);
  }
}

export async function deleteProductDoc(productId: string): Promise<void> {
  const docPath = `products/${productId}`;
  try {
    await deleteDoc(doc(db, "products", productId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}

export async function fetchStorePolicy(): Promise<{
  policy: StorePolicy;
  isSeeded: boolean;
}> {
  const docPath = "policies/store";
  try {
    const snap = await getDoc(doc(db, "policies", "store"));
    if (!snap.exists()) {
      return { policy: DEFAULT_POLICY, isSeeded: false };
    }
    const d = snap.data();
    return {
      policy: {
        storeName: String(d.storeName ?? DEFAULT_POLICY.storeName),
        delivery: String(d.delivery ?? DEFAULT_POLICY.delivery),
        returns: String(d.returns ?? DEFAULT_POLICY.returns),
        supportHours: String(d.supportHours ?? DEFAULT_POLICY.supportHours),
        extraNotes: String(d.extraNotes ?? ""),
      },
      isSeeded: true,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, docPath);
  }
}

export async function saveStorePolicyDoc(policy: StorePolicy): Promise<void> {
  const docPath = "policies/store";
  try {
    const ref = doc(db, "policies", "store");
    await setDoc(ref, {
      storeName: policy.storeName.trim().slice(0, 80) || "Style Hub",
      delivery: policy.delivery.trim().slice(0, 200),
      returns: policy.returns.trim().slice(0, 240),
      supportHours: policy.supportHours.trim().slice(0, 120),
      extraNotes: policy.extraNotes.trim().slice(0, 800),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath);
  }
}

export interface NewEnquiryPayload {
  kind: "enquiry" | "escalation";
  referenceId?: string;
  customerName: string;
  contact: string;
  orderReference?: string;
  relatedProduct?: string;
  topic: string;
  summary: string;
  priority: "normal" | "high";
}

export async function createEnquiryDoc(
  input: NewEnquiryPayload
): Promise<SupportRecord> {
  const prefix = input.kind === "escalation" ? "SH-ESC" : "SH-ENQ";
  const validRef =
    input.referenceId && /^SH-(ENQ|ESC)-[0-9]{4}$/.test(input.referenceId)
      ? input.referenceId
      : generateReference(prefix);
  const id = `${input.kind === "escalation" ? "esc" : "enq"}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const docPath = `enquiries/${id}`;

  const payload: Record<string, unknown> = {
    referenceId: validRef,
    kind: input.kind,
    customerName: input.customerName.trim().slice(0, 100),
    contact: input.contact.trim().slice(0, 160),
    topic: input.topic.trim().slice(0, 120),
    summary: input.summary.trim().slice(0, 1000),
    priority: input.priority === "high" || input.kind === "escalation" ? "high" : "normal",
    status: "open",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.orderReference && input.orderReference.trim()) {
    payload.orderReference = input.orderReference.trim().slice(0, 40);
  }
  if (input.relatedProduct && input.relatedProduct.trim()) {
    payload.relatedProduct = input.relatedProduct.trim().slice(0, 120);
  }

  try {
    await setDoc(doc(db, "enquiries", id), payload);
    return {
      id,
      referenceId: validRef,
      kind: input.kind,
      customerName: String(payload.customerName),
      contact: String(payload.contact),
      orderReference: payload.orderReference as string | undefined,
      relatedProduct: payload.relatedProduct as string | undefined,
      topic: String(payload.topic),
      summary: String(payload.summary),
      priority: payload.priority as "normal" | "high",
      status: "open",
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
}

export async function fetchEnquiriesAdmin(): Promise<SupportRecord[]> {
  const path = "enquiries";
  try {
    const q = query(collection(db, path), orderBy("createdAt", "desc"), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        referenceId: String(data.referenceId ?? d.id),
        kind: data.kind === "escalation" ? "escalation" : "enquiry",
        customerName: String(data.customerName ?? ""),
        contact: String(data.contact ?? ""),
        orderReference:
          typeof data.orderReference === "string" ? data.orderReference : undefined,
        relatedProduct:
          typeof data.relatedProduct === "string" ? data.relatedProduct : undefined,
        topic: String(data.topic ?? ""),
        summary: String(data.summary ?? ""),
        priority: data.priority === "high" ? "high" : "normal",
        status:
          data.status === "in_review" || data.status === "resolved"
            ? data.status
            : "open",
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function updateEnquiryStatusDoc(
  id: string,
  status: SupportRecord["status"]
): Promise<void> {
  const docPath = `enquiries/${id}`;
  try {
    await updateDoc(doc(db, "enquiries", id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function deleteEnquiryDoc(id: string): Promise<void> {
  const docPath = `enquiries/${id}`;
  try {
    await deleteDoc(doc(db, "enquiries", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}
