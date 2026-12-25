import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { Header } from "./components/Header";
import { SupportDesk } from "./components/SupportDesk";
import { CatalogView } from "./components/CatalogView";
import { PoliciesView } from "./components/PoliciesView";
import { EnquiriesView, type CreateEnquiryInput } from "./components/EnquiriesView";
import { ProductModal } from "./components/ProductModal";
import {
  DEFAULT_CATALOG,
  DEFAULT_POLICY,
  createInitialGreeting,
} from "./data/defaultStore";
import {
  auth,
  formatFriendlyFirestoreError,
  googleProvider,
} from "./lib/firebase";
import {
  checkIsAdmin,
  createEnquiryDoc,
  deleteEnquiryDoc,
  deleteProductDoc,
  fetchEnquiriesAdmin,
  fetchProducts,
  fetchStorePolicy,
  saveProductDoc,
  saveStorePolicyDoc,
  seedDefaultCatalog,
  updateEnquiryStatusDoc,
} from "./lib/firestoreStore";
import type {
  AppView,
  ChatMessage,
  Product,
  StorePolicy,
  SupportRecord,
  ToolAction,
} from "./types";

const MESSAGES_STORAGE_KEY = "stylehub_messages_v2";

function loadMessagesFromStorage(): ChatMessage[] {
  try {
    const raw = window.localStorage.getItem(MESSAGES_STORAGE_KEY);
    if (!raw) return [createInitialGreeting()];
    const parsed = JSON.parse(raw) as ChatMessage[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [createInitialGreeting()];
  } catch {
    return [createInitialGreeting()];
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>("support");

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [catalog, setCatalog] = useState<Product[]>(DEFAULT_CATALOG);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogSeeded, setCatalogSeeded] = useState(false);
  const [policy, setPolicy] = useState<StorePolicy>(DEFAULT_POLICY);

  const [messages, setMessages] = useState<ChatMessage[]>(loadMessagesFromStorage);

  const [records, setRecords] = useState<SupportRecord[]>([]);
  const [isLoadingRecords, setIsLoadingRecords] = useState(false);
  const [recordsError, setRecordsError] = useState<string | null>(null);

  const [isSending, setIsSending] = useState(false);
  const [lastUserPrompt, setLastUserPrompt] = useState<string>("");
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((text: string) => {
    setToast(text);
    window.setTimeout(() => {
      setToast((prev) => (prev === text ? null : prev));
    }, 3400);
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      void (async () => {
        const adminStatus = await checkIsAdmin(nextUser);
        if (!active) return;
        setIsAdmin(adminStatus);
        setAuthReady(true);
      })();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const loadCatalogAndPolicy = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const [prodResult, policyResult] = await Promise.all([
        fetchProducts(),
        fetchStorePolicy(),
      ]);
      setCatalog(prodResult.products);
      setCatalogSeeded(prodResult.isSeeded);
      setPolicy(policyResult.policy);
    } catch (err) {
      console.warn(
        "Unable to load catalogue/policy from database, using defaults:",
        err
      );
      setCatalog(DEFAULT_CATALOG);
      setCatalogSeeded(false);
      setPolicy(DEFAULT_POLICY);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalogAndPolicy();
  }, [loadCatalogAndPolicy]);

  const loadRecords = useCallback(async () => {
    if (!isAdmin) {
      setRecords([]);
      setRecordsError(null);
      setIsLoadingRecords(false);
      return;
    }
    setIsLoadingRecords(true);
    setRecordsError(null);
    try {
      const items = await fetchEnquiriesAdmin();
      setRecords(items);
    } catch (err) {
      setRecordsError(
        formatFriendlyFirestoreError(
          err,
          "Unable to load saved enquiries. Please try again."
        )
      );
    } finally {
      setIsLoadingRecords(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!authReady) return;
    void loadRecords();
  }, [authReady, isAdmin, loadRecords]);

  useEffect(() => {
    try {
      window.localStorage.setItem(MESSAGES_STORAGE_KEY, JSON.stringify(messages));
    } catch {
      // ignore storage errors
    }
  }, [messages]);

  const handleSignIn = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code?: unknown }).code)
          : "";
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        return;
      }
      showToast("Google sign-in could not be completed. Please try again.");
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
      setRecords([]);
      setIsAdmin(false);
      showToast("Signed out");
    } catch {
      showToast("Unable to sign out right now.");
    }
  }, [showToast]);

  const sendMessage = useCallback(
    async (text: string, isRetry = false) => {
      const trimmed = text.trim();
      if (!trimmed || isSending) return;

      setLastUserPrompt(trimmed);

      const historySnapshot = messages
        .filter((m) => !m.isError)
        .map((m) => ({ role: m.role, content: m.content }));

      if (!isRetry) {
        const userMsg: ChatMessage = {
          id: `usr-${Date.now()}`,
          role: "user",
          content: trimmed,
          timestamp: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, userMsg]);
      } else {
        setMessages((prev) => prev.filter((m) => !m.isError));
      }

      setIsSending(true);
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 30000);
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            message: trimmed,
            history: historySnapshot,
          }),
        });

        let data: {
          reply?: string;
          toolActions?: ToolAction[];
          privacyBlocked?: boolean;
          error?: string;
        } = {};
        try {
          data = await res.json();
        } catch {
          throw new Error("Received an unexpected response from the server. Please try again.");
        }

        if (!res.ok) {
          throw new Error(data.error || "Unable to reach Style Hub Support right now.");
        }

        const rawToolActions = Array.isArray(data.toolActions) ? data.toolActions : [];
        const verifiedToolActions: ToolAction[] = [];
        const savedRecords: SupportRecord[] = [];
        let persistenceFailureMessage: string | null = null;

        for (const action of rawToolActions) {
          if (
            (action.type === "enquiry" || action.type === "escalation") &&
            action.record
          ) {
            try {
              const saved = await createEnquiryDoc({
                kind: action.record.kind,
                referenceId: action.record.referenceId,
                customerName: action.record.customerName,
                contact: action.record.contact,
                orderReference: action.record.orderReference,
                relatedProduct: action.record.relatedProduct,
                topic: action.record.topic,
                summary: action.record.summary,
                priority: action.record.priority,
              });
              savedRecords.push(saved);
              verifiedToolActions.push({
                type: action.type,
                referenceId: saved.referenceId,
                record: saved,
              });
            } catch (err) {
              persistenceFailureMessage = formatFriendlyFirestoreError(
                err,
                "We couldn't save your enquiry to our database just now. Please submit it on the Enquiries page."
              );
            }
          } else {
            verifiedToolActions.push(action);
          }
        }

        if (savedRecords.length > 0) {
          if (isAdmin) {
            setRecords((prev) => [...savedRecords, ...prev]);
          }
          const first = savedRecords[0];
          showToast(
            first.kind === "escalation"
              ? `Escalated under ${first.referenceId}`
              : `Enquiry saved under ${first.referenceId}`
          );
        }

        let replyText =
          data.reply?.trim() ||
          "I'm sorry, I couldn't generate a response right now. Please try again.";
        if (persistenceFailureMessage) {
          replyText = `${replyText}\n\nNote: ${persistenceFailureMessage}`;
        }

        const assistantMsg: ChatMessage = {
          id: `ast-${Date.now()}`,
          role: "assistant",
          content: replyText,
          timestamp: new Date().toISOString(),
          toolActions: verifiedToolActions,
          privacyBlocked: Boolean(data.privacyBlocked),
        };
        setMessages((prev) => [...prev, assistantMsg]);
      } catch (err) {
        let message = "Something went wrong reaching Style Hub Support. Please try again.";
        if (err instanceof DOMException && err.name === "AbortError") {
          message = "The response took too long. Please try sending your message again.";
        } else if (err instanceof Error && err.message) {
          message = err.message;
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: "assistant",
            content: message,
            timestamp: new Date().toISOString(),
            isError: true,
          },
        ]);
      } finally {
        window.clearTimeout(timeoutId);
        setIsSending(false);
      }
    },
    [isAdmin, isSending, messages, showToast]
  );

  const handleNewChat = useCallback(() => {
    setMessages([createInitialGreeting()]);
    setLastUserPrompt("");
    setActiveView("support");
  }, []);

  const handleAskAboutProduct = useCallback(
    (product: Product) => {
      setActiveView("support");
      void sendMessage(
        `Can you share the price, sizes, and availability for the ${product.name}?`
      );
    },
    [sendMessage]
  );

  const handleSeedDefaults = useCallback(async () => {
    try {
      await seedDefaultCatalog();
      const prodResult = await fetchProducts();
      setCatalog(prodResult.products);
      setCatalogSeeded(prodResult.isSeeded);
      showToast("Default catalogue saved to database");
    } catch (err) {
      showToast(
        formatFriendlyFirestoreError(err, "Unable to save default catalogue.")
      );
    }
  }, [showToast]);

  const handleSaveProduct = useCallback(
    async (product: Product): Promise<boolean> => {
      const isNew = !catalogSeeded || !catalog.some((p) => p.id === product.id);
      try {
        await saveProductDoc(product, isNew);
        const prodResult = await fetchProducts();
        setCatalog(prodResult.products);
        setCatalogSeeded(prodResult.isSeeded);
        showToast(`Saved ${product.name}`);
        return true;
      } catch (err) {
        showToast(formatFriendlyFirestoreError(err, "Could not save catalog item."));
        return false;
      }
    },
    [catalog, catalogSeeded, showToast]
  );

  const handleDeleteProduct = useCallback(
    async (productId: string): Promise<boolean> => {
      try {
        await deleteProductDoc(productId);
        const prodResult = await fetchProducts();
        setCatalog(prodResult.products);
        setCatalogSeeded(prodResult.isSeeded);
        showToast("Catalog item removed");
        return true;
      } catch (err) {
        showToast(formatFriendlyFirestoreError(err, "Could not remove catalog item."));
        return false;
      }
    },
    [showToast]
  );

  const handleSavePolicy = useCallback(
    async (next: StorePolicy): Promise<boolean> => {
      try {
        await saveStorePolicyDoc(next);
        setPolicy(next);
        showToast("Store policy updated");
        return true;
      } catch (err) {
        showToast(formatFriendlyFirestoreError(err, "Could not update store policy."));
        return false;
      }
    },
    [showToast]
  );

  const handleCreateEnquiry = useCallback(
    async (payload: CreateEnquiryInput) => {
      try {
        const record = await createEnquiryDoc({
          kind: payload.kind,
          customerName: payload.customerName,
          contact: payload.contact,
          orderReference: payload.orderReference,
          relatedProduct: payload.relatedProduct,
          topic: payload.topic,
          summary: payload.summary,
          priority: payload.priority,
        });
        if (isAdmin) {
          setRecords((prev) => [record, ...prev]);
        }
        showToast(
          record.kind === "escalation"
            ? `Escalation saved (${record.referenceId})`
            : `Enquiry submitted (${record.referenceId})`
        );
        return { record };
      } catch (err) {
        return {
          error: formatFriendlyFirestoreError(
            err,
            "We couldn't save your enquiry right now. Please try again."
          ),
        };
      }
    },
    [isAdmin, showToast]
  );

  const handleUpdateRecordStatus = useCallback(
    async (id: string, status: SupportRecord["status"]) => {
      try {
        await updateEnquiryStatusDoc(id, status);
        setRecords((prev) =>
          prev.map((rec) => (rec.id === id ? { ...rec, status } : rec))
        );
        showToast("Status updated");
      } catch (err) {
        showToast(
          formatFriendlyFirestoreError(err, "Could not update record status.")
        );
      }
    },
    [showToast]
  );

  const handleDeleteRecord = useCallback(
    async (id: string) => {
      try {
        await deleteEnquiryDoc(id);
        setRecords((prev) => prev.filter((rec) => rec.id !== id));
        showToast("Record deleted");
      } catch (err) {
        showToast(formatFriendlyFirestoreError(err, "Could not delete record."));
      }
    },
    [showToast]
  );

  const openRecordCount = isAdmin
    ? records.filter((r) => r.status !== "resolved").length
    : 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F8F7] text-[#141416]">
      <Header
        activeView={activeView}
        onSelectView={setActiveView}
        onNewChat={handleNewChat}
        openRecordCount={openRecordCount}
      />

      <div className="flex-1">
        {activeView === "support" && (
          <SupportDesk
            messages={messages}
            catalog={catalog}
            policy={policy}
            isSending={isSending}
            onSendMessage={(text) => void sendMessage(text)}
            onRetryLast={() => {
              if (lastUserPrompt) void sendMessage(lastUserPrompt, true);
            }}
            onOpenCatalog={() => setActiveView("catalog")}
            onOpenEnquiries={() => setActiveView("enquiries")}
          />
        )}

        {activeView === "catalog" && (
          <CatalogView
            catalog={catalog}
            isLoading={catalogLoading}
            isSeeded={catalogSeeded}
            isAdmin={isAdmin}
            authReady={authReady}
            onSignIn={() => void handleSignIn()}
            onSeedDefaults={() => void handleSeedDefaults()}
            onAskAboutProduct={handleAskAboutProduct}
            onAddProduct={() => {
              setEditingProduct(null);
              setModalOpen(true);
            }}
            onEditProduct={(product) => {
              setEditingProduct(product);
              setModalOpen(true);
            }}
          />
        )}

        {activeView === "policies" && (
          <PoliciesView
            policy={policy}
            isAdmin={isAdmin}
            authReady={authReady}
            onSignIn={() => void handleSignIn()}
            onSavePolicy={handleSavePolicy}
          />
        )}

        {activeView === "enquiries" && (
          <EnquiriesView
            user={user}
            authReady={authReady}
            isAdmin={isAdmin}
            onSignIn={() => void handleSignIn()}
            onSignOut={() => void handleSignOut()}
            records={records}
            catalog={catalog}
            isLoadingRecords={isLoadingRecords}
            recordsError={recordsError}
            onRetryLoadRecords={() => void loadRecords()}
            onCreateEnquiry={handleCreateEnquiry}
            onUpdateStatus={handleUpdateRecordStatus}
            onDeleteRecord={handleDeleteRecord}
            onOpenSupport={() => setActiveView("support")}
          />
        )}
      </div>

      <footer className="border-t border-[#E5E5E2] bg-white mt-auto">
        <div className="max-w-[1380px] mx-auto px-5 sm:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#7A7A82]">
          <span>Style Hub Customer Support</span>
          <span>
            Delivery: {policy.delivery} · Returns: {policy.returns} · Support: {policy.supportHours}
          </span>
        </div>
      </footer>

      <ProductModal
        open={modalOpen}
        initialProduct={editingProduct}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveProduct}
        onDelete={handleDeleteProduct}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 text-sm font-medium text-white bg-[#141416] rounded-md shadow-md animate-message-in"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
