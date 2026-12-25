import { useMemo, useState, type FormEvent } from "react";
import type { User } from "firebase/auth";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  LogIn,
  LogOut,
  MessageSquare,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { Product, SupportRecord } from "../types";
import {
  detectSensitiveInput,
  formatDateShort,
  formatPrice,
  formatStockSummary,
  isValidEmail,
  isValidPhone,
} from "../utils/privacyGuard";

export interface CreateEnquiryInput {
  kind: "enquiry" | "escalation";
  customerName: string;
  contact: string;
  relatedProduct?: string;
  orderReference?: string;
  topic: string;
  summary: string;
  priority: "normal" | "high";
}

interface EnquiriesViewProps {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  records: SupportRecord[];
  catalog: Product[];
  isLoadingRecords: boolean;
  recordsError: string | null;
  onRetryLoadRecords: () => void;
  onCreateEnquiry: (
    payload: CreateEnquiryInput
  ) => Promise<{ record?: SupportRecord; error?: string; fieldErrors?: Record<string, string> }>;
  onUpdateStatus: (id: string, status: SupportRecord["status"]) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
  onOpenSupport: () => void;
}

type RecordFilter = "all" | "enquiry" | "escalation";

export function EnquiriesView({
  user,
  authReady,
  isAdmin,
  onSignIn,
  onSignOut,
  records,
  catalog,
  isLoadingRecords,
  recordsError,
  onRetryLoadRecords,
  onCreateEnquiry,
  onUpdateStatus,
  onDeleteRecord,
  onOpenSupport,
}: EnquiriesViewProps) {
  const [filter, setFilter] = useState<RecordFilter>("all");
  const [query, setQuery] = useState("");

  // Customer enquiry submission form state (open to all visitors)
  const [kind, setKind] = useState<"enquiry" | "escalation">("enquiry");
  const [customerName, setCustomerName] = useState("");
  const [contact, setContact] = useState("");
  const [relatedProduct, setRelatedProduct] = useState("");
  const [orderReference, setOrderReference] = useState("");
  const [topic, setTopic] = useState("");
  const [summary, setSummary] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedRecord, setConfirmedRecord] = useState<SupportRecord | null>(null);
  const [busyRecordId, setBusyRecordId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((rec) => {
      if (filter !== "all" && rec.kind !== filter) return false;
      if (!q) return true;
      return [
        rec.referenceId,
        rec.customerName,
        rec.contact,
        rec.topic,
        rec.summary,
        rec.relatedProduct ?? "",
        rec.orderReference ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [records, filter, query]);

  const privacyWarning = useMemo(() => {
    const combined = `${customerName} ${contact} ${orderReference} ${topic} ${summary}`;
    return combined.trim().length > 0 ? detectSensitiveInput(combined) : null;
  }, [customerName, contact, orderReference, topic, summary]);

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (formError) setFormError(null);
  };

  const validateClient = (): Record<string, string> => {
    const errors: Record<string, string> = {};
    const nameTrimmed = customerName.trim();
    const contactTrimmed = contact.trim();
    const orderTrimmed = orderReference.trim();
    const topicTrimmed = topic.trim();
    const summaryTrimmed = summary.trim();

    if (nameTrimmed.length < 2) {
      errors.customerName = "Please enter your name (at least 2 characters).";
    } else if (nameTrimmed.length > 100) {
      errors.customerName = "Name must be 100 characters or fewer.";
    }

    if (!contactTrimmed) {
      errors.contact = "Please enter your email address or phone number.";
    } else if (!isValidEmail(contactTrimmed) && !isValidPhone(contactTrimmed)) {
      errors.contact = "Enter a valid email address or 7–15 digit phone number.";
    }

    if (
      orderTrimmed &&
      (!/^[A-Za-z0-9#\-_ ]+$/.test(orderTrimmed) || orderTrimmed.length > 40)
    ) {
      errors.orderReference =
        "Use only letters, numbers, spaces, # or hyphens (max 40 chars).";
    }

    if (topicTrimmed.length < 3) {
      errors.topic = "Please enter a brief subject (at least 3 characters).";
    } else if (topicTrimmed.length > 120) {
      errors.topic = "Subject must be 120 characters or fewer.";
    }

    if (summaryTrimmed.length < 10) {
      errors.summary = "Please provide a few more details (at least 10 characters).";
    } else if (summaryTrimmed.length > 1000) {
      errors.summary = "Message must be 1,000 characters or fewer.";
    }

    if (privacyWarning) {
      errors.summary = privacyWarning;
    }

    return errors;
  };

  const resetForm = () => {
    setKind("enquiry");
    setCustomerName("");
    setContact("");
    setRelatedProduct("");
    setOrderReference("");
    setTopic("");
    setSummary("");
    setFieldErrors({});
    setFormError(null);
    setConfirmedRecord(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const errors = validateClient();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError("Please fix the highlighted fields before submitting.");
      return;
    }

    setFieldErrors({});
    setFormError(null);
    setIsSubmitting(true);

    try {
      const result = await onCreateEnquiry({
        kind,
        customerName: customerName.trim(),
        contact: contact.trim(),
        relatedProduct: relatedProduct || undefined,
        orderReference: orderReference.trim() || undefined,
        topic: topic.trim(),
        summary: summary.trim(),
        priority: kind === "escalation" ? "high" : "normal",
      });

      if (result.error || !result.record) {
        if (result.fieldErrors) setFieldErrors(result.fieldErrors);
        setFormError(
          result.error || "Unable to submit your enquiry right now. Please try again."
        );
        return;
      }

      setConfirmedRecord(result.record);
      setCustomerName("");
      setContact("");
      setRelatedProduct("");
      setOrderReference("");
      setTopic("");
      setSummary("");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStatusChange = async (id: string, status: SupportRecord["status"]) => {
    setBusyRecordId(id);
    try {
      await onUpdateStatus(id, status);
    } finally {
      setBusyRecordId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyRecordId(id);
    try {
      await onDeleteRecord(id);
    } finally {
      setBusyRecordId(null);
    }
  };

  return (
    <main className="max-w-[1380px] mx-auto px-5 sm:px-8 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[#E5E5E2] pb-6">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141416] tracking-tight">
            Enquiries &amp; Escalations
          </h1>
          <p className="text-[15px] text-[#5C5C63] leading-relaxed">
            Submit a customer enquiry securely to our database. Submitted customer records are visible only to signed-in Style Hub staff.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#5C5C63] hover:text-[#141416] border border-[#E5E5E2] bg-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          ) : null}
          <button
            type="button"
            onClick={onOpenSupport}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#141416] hover:bg-[#1E3A5F] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer w-fit"
          >
            <MessageSquare className="w-4 h-4" />
            Open support chat
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[400px_minmax(0,1fr)] gap-8 items-start">
        {/* Customer Enquiry Submission Form (public) */}
        <section
          aria-labelledby="enquiry-form-heading"
          className="bg-white border border-[#E5E5E2] rounded-lg p-6"
        >
          {confirmedRecord ? (
            <div className="space-y-5 animate-message-in" role="status" aria-live="polite">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#1F4D3F] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h2
                    id="enquiry-form-heading"
                    className="font-display text-xl font-semibold text-[#141416]"
                  >
                    {confirmedRecord.kind === "escalation"
                      ? "Escalation submitted"
                      : "Enquiry received"}
                  </h2>
                  <p className="text-sm text-[#5C5C63] leading-relaxed">
                    Your request has been saved securely for the Style Hub team. Support hours are Monday–Saturday.
                  </p>
                </div>
              </div>

              <dl className="divide-y divide-[#E5E5E2] border-y border-[#E5E5E2] text-sm">
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#5C5C63]">Reference ID</dt>
                  <dd className="font-mono tabular-nums font-medium text-[#141416]">
                    {confirmedRecord.referenceId}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#5C5C63]">Name</dt>
                  <dd className="text-[#141416] font-medium text-right">
                    {confirmedRecord.customerName}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#5C5C63]">Contact</dt>
                  <dd className="text-[#141416] text-right truncate max-w-[200px]">
                    {confirmedRecord.contact}
                  </dd>
                </div>
                {confirmedRecord.relatedProduct && (
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-[#5C5C63]">Product</dt>
                    <dd className="text-[#141416] text-right">
                      {confirmedRecord.relatedProduct}
                    </dd>
                  </div>
                )}
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#5C5C63]">Subject</dt>
                  <dd className="text-[#141416] text-right">
                    {confirmedRecord.topic}
                  </dd>
                </div>
              </dl>

              <p className="text-xs text-[#5C5C63] leading-relaxed">
                Keep your reference number handy if you follow up via chat or with a representative.
              </p>

              <button
                type="button"
                onClick={resetForm}
                className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#141416] hover:bg-[#1E3A5F] rounded-md transition-colors cursor-pointer"
              >
                Submit another enquiry
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <h2
                  id="enquiry-form-heading"
                  className="font-display text-xl font-semibold text-[#141416]"
                >
                  Submit an enquiry
                </h2>
                <p className="text-xs text-[#5C5C63] mt-1 leading-relaxed">
                  Share your question or issue and our team will respond Monday–Saturday.
                </p>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 px-3.5 py-2.5 text-xs text-[#8B2635] bg-[#8B2635]/6 border border-[#8B2635]/20 rounded-md"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {privacyWarning && !formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 px-3 py-2 text-xs text-[#8B2635] bg-[#8B2635]/6 rounded-md"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{privacyWarning}</span>
                </div>
              )}

              <div>
                <span className="block text-xs font-medium text-[#5C5C63] mb-1.5">
                  Request type
                </span>
                <div className="grid grid-cols-2 gap-1 p-1 bg-[#EFEEEA] rounded-lg">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setKind("enquiry")}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      kind === "enquiry"
                        ? "bg-white text-[#141416] shadow-xs"
                        : "text-[#5C5C63] hover:text-[#141416]"
                    }`}
                  >
                    General enquiry
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setKind("escalation")}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      kind === "escalation"
                        ? "bg-white text-[#141416] shadow-xs"
                        : "text-[#5C5C63] hover:text-[#141416]"
                    }`}
                  >
                    Human escalation
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="enq-name"
                  className="block text-xs font-medium text-[#5C5C63] mb-1.5"
                >
                  Full name <span className="text-[#8B2635]">*</span>
                </label>
                <input
                  id="enq-name"
                  type="text"
                  autoComplete="name"
                  disabled={isSubmitting}
                  value={customerName}
                  onChange={(e) => {
                    setCustomerName(e.target.value);
                    clearFieldError("customerName");
                  }}
                  aria-invalid={Boolean(fieldErrors.customerName)}
                  aria-describedby={fieldErrors.customerName ? "enq-name-err" : undefined}
                  placeholder="e.g. Aarav Mehta"
                  className={`w-full px-3.5 py-2.5 text-sm bg-[#F8F8F7] border rounded-md text-[#141416] placeholder:text-[#7A7A82] focus:bg-white transition-colors disabled:opacity-60 ${
                    fieldErrors.customerName
                      ? "border-[#8B2635] focus:border-[#8B2635]"
                      : "border-[#E5E5E2] focus:border-[#1E3A5F]"
                  }`}
                />
                {fieldErrors.customerName && (
                  <p id="enq-name-err" className="text-xs text-[#8B2635] mt-1">
                    {fieldErrors.customerName}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="enq-contact"
                  className="block text-xs font-medium text-[#5C5C63] mb-1.5"
                >
                  Email or phone number <span className="text-[#8B2635]">*</span>
                </label>
                <input
                  id="enq-contact"
                  type="text"
                  disabled={isSubmitting}
                  value={contact}
                  onChange={(e) => {
                    setContact(e.target.value);
                    clearFieldError("contact");
                  }}
                  aria-invalid={Boolean(fieldErrors.contact)}
                  aria-describedby={fieldErrors.contact ? "enq-contact-err" : undefined}
                  placeholder="name@example.com or +91 98765 43210"
                  className={`w-full px-3.5 py-2.5 text-sm bg-[#F8F8F7] border rounded-md text-[#141416] placeholder:text-[#7A7A82] focus:bg-white transition-colors disabled:opacity-60 ${
                    fieldErrors.contact
                      ? "border-[#8B2635] focus:border-[#8B2635]"
                      : "border-[#E5E5E2] focus:border-[#1E3A5F]"
                  }`}
                />
                {fieldErrors.contact && (
                  <p id="enq-contact-err" className="text-xs text-[#8B2635] mt-1">
                    {fieldErrors.contact}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="enq-product"
                    className="block text-xs font-medium text-[#5C5C63] mb-1.5"
                  >
                    Product (optional)
                  </label>
                  <select
                    id="enq-product"
                    disabled={isSubmitting}
                    value={relatedProduct}
                    onChange={(e) => {
                      setRelatedProduct(e.target.value);
                      clearFieldError("relatedProduct");
                    }}
                    className="w-full px-3 py-2.5 text-sm bg-[#F8F8F7] border border-[#E5E5E2] rounded-md text-[#141416] focus:border-[#1E3A5F] focus:bg-white transition-colors disabled:opacity-60"
                  >
                    <option value="">General / Other</option>
                    {catalog.map((item) => (
                      <option key={item.id} value={item.name}>
                        {item.name} ({formatPrice(item.price, item.currency)} ·{" "}
                        {formatStockSummary(item.stockStatus, item.stockQuantity)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="enq-order"
                    className="block text-xs font-medium text-[#5C5C63] mb-1.5"
                  >
                    Order ref (optional)
                  </label>
                  <input
                    id="enq-order"
                    type="text"
                    disabled={isSubmitting}
                    value={orderReference}
                    onChange={(e) => {
                      setOrderReference(e.target.value);
                      clearFieldError("orderReference");
                    }}
                    aria-invalid={Boolean(fieldErrors.orderReference)}
                    placeholder="e.g. #SH-4021"
                    className={`w-full px-3.5 py-2.5 text-sm font-mono bg-[#F8F8F7] border rounded-md text-[#141416] placeholder:text-[#7A7A82] placeholder:font-sans focus:bg-white transition-colors disabled:opacity-60 ${
                      fieldErrors.orderReference
                        ? "border-[#8B2635] focus:border-[#8B2635]"
                        : "border-[#E5E5E2] focus:border-[#1E3A5F]"
                    }`}
                  />
                  {fieldErrors.orderReference && (
                    <p className="text-xs text-[#8B2635] mt-1">
                      {fieldErrors.orderReference}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="enq-topic"
                  className="block text-xs font-medium text-[#5C5C63] mb-1.5"
                >
                  Subject <span className="text-[#8B2635]">*</span>
                </label>
                <input
                  id="enq-topic"
                  type="text"
                  disabled={isSubmitting}
                  value={topic}
                  onChange={(e) => {
                    setTopic(e.target.value);
                    clearFieldError("topic");
                  }}
                  aria-invalid={Boolean(fieldErrors.topic)}
                  aria-describedby={fieldErrors.topic ? "enq-topic-err" : undefined}
                  placeholder="e.g. Size availability for Blue Denim Jeans"
                  className={`w-full px-3.5 py-2.5 text-sm bg-[#F8F8F7] border rounded-md text-[#141416] placeholder:text-[#7A7A82] focus:bg-white transition-colors disabled:opacity-60 ${
                    fieldErrors.topic
                      ? "border-[#8B2635] focus:border-[#8B2635]"
                      : "border-[#E5E5E2] focus:border-[#1E3A5F]"
                  }`}
                />
                {fieldErrors.topic && (
                  <p id="enq-topic-err" className="text-xs text-[#8B2635] mt-1">
                    {fieldErrors.topic}
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="enq-summary"
                    className="block text-xs font-medium text-[#5C5C63]"
                  >
                    Message <span className="text-[#8B2635]">*</span>
                  </label>
                  <span className="text-[11px] font-mono tabular-nums text-[#7A7A82]">
                    {summary.length}/1000
                  </span>
                </div>
                <textarea
                  id="enq-summary"
                  rows={4}
                  maxLength={1000}
                  disabled={isSubmitting}
                  value={summary}
                  onChange={(e) => {
                    setSummary(e.target.value);
                    clearFieldError("summary");
                  }}
                  aria-invalid={Boolean(fieldErrors.summary)}
                  aria-describedby={fieldErrors.summary ? "enq-summary-err" : undefined}
                  placeholder="Tell us how we can help. Never include passwords, OTPs, or payment card details."
                  className={`w-full px-3.5 py-2.5 text-sm bg-[#F8F8F7] border rounded-md text-[#141416] placeholder:text-[#7A7A82] focus:bg-white transition-colors resize-none disabled:opacity-60 ${
                    fieldErrors.summary
                      ? "border-[#8B2635] focus:border-[#8B2635]"
                      : "border-[#E5E5E2] focus:border-[#1E3A5F]"
                  }`}
                />
                {fieldErrors.summary && (
                  <p id="enq-summary-err" className="text-xs text-[#8B2635] mt-1">
                    {fieldErrors.summary}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#141416] hover:bg-[#1E3A5F] rounded-md transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Submitting…
                  </>
                ) : kind === "escalation" ? (
                  "Submit escalation"
                ) : (
                  "Submit enquiry"
                )}
              </button>

              <p className="text-[11px] text-[#7A7A82]">
                Never share passwords, OTPs, or payment card details.
              </p>
            </form>
          )}
        </section>

        {/* Staff-only Enquiries Inbox (PII Protected) */}
        <section aria-label="Staff enquiries inbox" className="space-y-5 min-w-0">
          {!authReady ? (
            <div className="bg-white border border-[#E5E5E2] rounded-lg py-16 px-6 flex items-center justify-center gap-2.5 text-sm text-[#5C5C63]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Checking staff session…</span>
            </div>
          ) : !user ? (
            <div className="bg-white border border-[#E5E5E2] rounded-lg py-14 px-6 sm:px-10 text-center space-y-4">
              <ShieldCheck className="w-7 h-7 text-[#1E3A5F] mx-auto stroke-[1.5]" />
              <div className="space-y-1.5 max-w-md mx-auto">
                <h2 className="font-display text-2xl font-semibold text-[#141416]">
                  Staff inbox protected
                </h2>
                <p className="text-sm text-[#5C5C63] leading-relaxed">
                  To protect customer privacy, submitted enquiries and contact details are only accessible to signed-in Style Hub staff. Customers can still submit requests using the form on the left.
                </p>
              </div>
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#141416] hover:bg-[#1E3A5F] rounded-md transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                Sign in with Google
              </button>
            </div>
          ) : !isAdmin ? (
            <div className="bg-white border border-[#E5E5E2] rounded-lg py-14 px-6 sm:px-10 text-center space-y-4">
              <AlertCircle className="w-7 h-7 text-[#8B2635] mx-auto stroke-[1.5]" />
              <div className="space-y-1.5 max-w-md mx-auto">
                <h2 className="font-display text-xl font-semibold text-[#141416]">
                  Staff access required
                </h2>
                <p className="text-sm text-[#5C5C63] leading-relaxed">
                  You are signed in as <span className="font-medium text-[#141416]">{user.email}</span>, which is not authorised to view customer enquiries. Please sign in with a Style Hub staff account.
                </p>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#141416] border border-[#E5E5E2] bg-[#F8F8F7] hover:bg-[#EFEEEA] rounded-md transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sign out
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div
                  role="tablist"
                  aria-label="Filter support records"
                  className="flex flex-wrap items-center gap-1 p-1 bg-[#EFEEEA] rounded-lg w-fit"
                >
                  {(
                    [
                      { id: "all", label: `All (${records.length})` },
                      {
                        id: "enquiry",
                        label: `Enquiries (${records.filter((r) => r.kind === "enquiry").length})`,
                      },
                      {
                        id: "escalation",
                        label: `Escalations (${records.filter((r) => r.kind === "escalation").length})`,
                      },
                    ] as const
                  ).map((tab) => {
                    const active = filter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        role="tab"
                        type="button"
                        aria-selected={active}
                        onClick={() => setFilter(tab.id)}
                        className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? "bg-white text-[#141416] shadow-xs"
                            : "text-[#5C5C63] hover:text-[#141416]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-[#7A7A82] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <label htmlFor="enquiries-search" className="sr-only">
                    Search enquiries
                  </label>
                  <input
                    id="enquiries-search"
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search records…"
                    className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-[#E5E5E2] rounded-md text-[#141416] placeholder:text-[#7A7A82] focus:border-[#1E3A5F] transition-colors"
                  />
                </div>
              </div>

              {recordsError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm text-[#8B2635] bg-[#8B2635]/6 border border-[#8B2635]/20 rounded-lg"
                >
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{recordsError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={onRetryLoadRecords}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#141416] hover:text-[#1E3A5F] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Retry
                  </button>
                </div>
              )}

              {isLoadingRecords ? (
                <div className="bg-white border border-[#E5E5E2] rounded-lg py-16 px-6 flex items-center justify-center gap-2.5 text-sm text-[#5C5C63]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading enquiries…</span>
                </div>
              ) : filtered.length === 0 ? (
                <div className="bg-white border border-[#E5E5E2] rounded-lg py-16 px-6 text-center space-y-3">
                  <h2 className="font-display text-xl font-semibold text-[#141416]">
                    {records.length === 0 ? "No enquiries logged yet" : "No matching records"}
                  </h2>
                  <p className="text-sm text-[#5C5C63] max-w-md mx-auto leading-relaxed">
                    {records.length === 0
                      ? "Enquiries submitted through the form or collected during support chats will appear here with unique reference numbers."
                      : "Adjust your search query or filter tab to see other records."}
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-[#E5E5E2] rounded-lg overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[680px]">
                      <thead>
                        <tr className="border-b border-[#E5E5E2] text-xs font-medium text-[#5C5C63] bg-[#F8F8F7]">
                          <th className="py-3.5 px-4">Reference</th>
                          <th className="py-3.5 px-4">Customer</th>
                          <th className="py-3.5 px-4">Details</th>
                          <th className="py-3.5 px-4">Logged</th>
                          <th className="py-3.5 px-4">Status</th>
                          <th className="py-3.5 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E5E2] text-sm">
                        {filtered.map((rec) => {
                          const isBusy = busyRecordId === rec.id;
                          return (
                            <tr
                              key={rec.id}
                              className={`align-top hover:bg-[#F8F8F7]/60 transition-colors ${
                                isBusy ? "opacity-60" : ""
                              }`}
                            >
                              <td className="py-4 px-4 whitespace-nowrap">
                                <p className="font-mono text-xs tabular-nums text-[#141416]">
                                  {rec.referenceId}
                                </p>
                                <p
                                  className={`text-xs mt-1 font-medium ${
                                    rec.kind === "escalation"
                                      ? "text-[#1E3A5F]"
                                      : "text-[#5C5C63]"
                                  }`}
                                >
                                  {rec.kind === "escalation" ? "Escalation" : "Enquiry"}
                                  {rec.priority === "high" ? " · High" : ""}
                                </p>
                              </td>
                              <td className="py-4 px-4">
                                <p className="font-medium text-[#141416]">{rec.customerName}</p>
                                <p className="text-xs text-[#5C5C63] mt-0.5 break-all">
                                  {rec.contact}
                                </p>
                                {rec.orderReference && (
                                  <p className="text-xs font-mono text-[#7A7A82] mt-0.5">
                                    Order {rec.orderReference}
                                  </p>
                                )}
                              </td>
                              <td className="py-4 px-4 max-w-sm">
                                <p className="font-medium text-[#141416]">{rec.topic}</p>
                                <p className="text-xs text-[#5C5C63] mt-0.5 leading-relaxed">
                                  {rec.summary}
                                </p>
                                {rec.relatedProduct && (
                                  <p className="text-xs text-[#7A7A82] mt-1">
                                    Item: {rec.relatedProduct}
                                  </p>
                                )}
                              </td>
                              <td className="py-4 px-4 text-xs text-[#5C5C63] tabular-nums whitespace-nowrap">
                                {formatDateShort(rec.createdAt)}
                              </td>
                              <td className="py-4 px-4 whitespace-nowrap">
                                <label htmlFor={`status-${rec.id}`} className="sr-only">
                                  Status for {rec.referenceId}
                                </label>
                                <select
                                  id={`status-${rec.id}`}
                                  disabled={isBusy}
                                  value={rec.status}
                                  onChange={(e) =>
                                    void handleStatusChange(
                                      rec.id,
                                      e.target.value as SupportRecord["status"]
                                    )
                                  }
                                  className="text-xs font-medium px-2.5 py-1.5 bg-[#F8F8F7] border border-[#E5E5E2] rounded-md text-[#141416] focus:border-[#1E3A5F] cursor-pointer disabled:cursor-not-allowed"
                                >
                                  <option value="open">Open</option>
                                  <option value="in_review">In review</option>
                                  <option value="resolved">Resolved</option>
                                </select>
                              </td>
                              <td className="py-4 px-4 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleDelete(rec.id)}
                                  aria-label={`Delete ${rec.referenceId}`}
                                  className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#7A7A82] hover:text-[#8B2635] hover:bg-[#8B2635]/8 transition-colors cursor-pointer disabled:cursor-not-allowed"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
