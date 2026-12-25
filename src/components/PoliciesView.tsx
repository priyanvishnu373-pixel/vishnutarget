import { useEffect, useState, type FormEvent } from "react";
import { Loader2, LogIn, ShieldCheck } from "lucide-react";
import type { StorePolicy } from "../types";
import { HERO_ATELIER_IMAGE } from "../data/defaultStore";
import { ImageWithFallback } from "./ImageWithFallback";

interface PoliciesViewProps {
  policy: StorePolicy;
  isAdmin: boolean;
  authReady: boolean;
  onSignIn: () => void;
  onSavePolicy: (policy: StorePolicy) => Promise<boolean>;
}

export function PoliciesView({
  policy,
  isAdmin,
  authReady,
  onSignIn,
  onSavePolicy,
}: PoliciesViewProps) {
  const [delivery, setDelivery] = useState(policy.delivery);
  const [returns, setReturns] = useState(policy.returns);
  const [supportHours, setSupportHours] = useState(policy.supportHours);
  const [extraNotes, setExtraNotes] = useState(policy.extraNotes);
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDelivery(policy.delivery);
    setReturns(policy.returns);
    setSupportHours(policy.supportHours);
    setExtraNotes(policy.extraNotes);
  }, [policy]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      const ok = await onSavePolicy({
        storeName: policy.storeName || "Style Hub",
        delivery: delivery.trim() || "3–7 business days.",
        returns: returns.trim() || "Within 7 days of delivery, subject to store policy.",
        supportHours: supportHours.trim() || "Monday–Saturday.",
        extraNotes: extraNotes.trim(),
      });
      if (ok) {
        setSavedNotice(true);
        window.setTimeout(() => setSavedNotice(false), 2600);
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <main className="max-w-[1380px] mx-auto px-5 sm:px-8 py-8 space-y-8">
      <div className="border-b border-[#E5E5E2] pb-6 space-y-1.5 max-w-2xl">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141416] tracking-tight">
          Store Policies
        </h1>
        <p className="text-[15px] text-[#5C5C63] leading-relaxed">
          Verified delivery, return, and customer service guidelines used by the Style Hub support agent. Any promise outside these terms is never authorised.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px] gap-8 items-start">
        <div className="space-y-6">
          <div className="bg-white border border-[#E5E5E2] rounded-lg overflow-hidden">
            <div className="aspect-[16/7] w-full bg-[#F4F4F2] overflow-hidden">
              <ImageWithFallback
                src={HERO_ATELIER_IMAGE}
                alt="Style Hub boutique garment display"
                fallbackTitle="Style Hub"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="divide-y divide-[#E5E5E2] px-6 sm:px-8">
              <div className="py-6 grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-2 sm:gap-6">
                <h2 className="text-sm font-semibold text-[#141416]">Delivery timeframe</h2>
                <div className="space-y-1">
                  <p className="text-[15px] text-[#141416]">{policy.delivery}</p>
                  <p className="text-sm text-[#5C5C63]">
                    Orders are dispatched on business days. Unauthorised expedited delivery guarantees are never offered by support.
                  </p>
                </div>
              </div>

              <div className="py-6 grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-2 sm:gap-6">
                <h2 className="text-sm font-semibold text-[#141416]">Returns &amp; refunds</h2>
                <div className="space-y-1">
                  <p className="text-[15px] text-[#141416]">{policy.returns}</p>
                  {policy.extraNotes && (
                    <p className="text-sm text-[#5C5C63]">{policy.extraNotes}</p>
                  )}
                </div>
              </div>

              <div className="py-6 grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-2 sm:gap-6">
                <h2 className="text-sm font-semibold text-[#141416]">Customer support</h2>
                <div className="space-y-1">
                  <p className="text-[15px] text-[#141416]">{policy.supportHours}</p>
                  <p className="text-sm text-[#5C5C63]">
                    Complex order disputes, damaged deliveries, and refund exceptions are escalated to a human representative for review.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E5E5E2] rounded-lg p-6 sm:px-8 flex items-start gap-4">
            <ShieldCheck className="w-5 h-5 text-[#1E3A5F] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-[#141416]">
                Security and privacy standard
              </h2>
              <p className="text-sm text-[#5C5C63] leading-relaxed">
                Style Hub never requests passwords, one-time passcodes (OTPs), PINs, or payment card details inside support conversations. Both the chat composer and server actively detect and decline sensitive credentials.
              </p>
            </div>
          </div>
        </div>

        {/* Staff-only policy editor */}
        {isAdmin ? (
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-[#E5E5E2] rounded-lg p-6 space-y-5"
          >
            <div>
              <h2 className="font-display text-lg font-semibold text-[#141416]">
                Update store policy
              </h2>
              <p className="text-xs text-[#5C5C63] mt-1">
                Saved directly to the database and used by the support agent for all visitors.
              </p>
            </div>

            <div>
              <label htmlFor="pol-delivery" className="block text-xs font-medium text-[#5C5C63] mb-1.5">
                Delivery policy
              </label>
              <input
                id="pol-delivery"
                type="text"
                maxLength={200}
                disabled={isSaving}
                value={delivery}
                onChange={(e) => setDelivery(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F7] border border-[#E5E5E2] rounded-md text-[#141416] focus:border-[#1E3A5F] focus:bg-white transition-colors"
              />
            </div>

            <div>
              <label htmlFor="pol-returns" className="block text-xs font-medium text-[#5C5C63] mb-1.5">
                Returns &amp; refund policy
              </label>
              <input
                id="pol-returns"
                type="text"
                maxLength={240}
                disabled={isSaving}
                value={returns}
                onChange={(e) => setReturns(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F7] border border-[#E5E5E2] rounded-md text-[#141416] focus:border-[#1E3A5F] focus:bg-white transition-colors"
              />
            </div>

            <div>
              <label htmlFor="pol-hours" className="block text-xs font-medium text-[#5C5C63] mb-1.5">
                Support hours
              </label>
              <input
                id="pol-hours"
                type="text"
                maxLength={120}
                disabled={isSaving}
                value={supportHours}
                onChange={(e) => setSupportHours(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F7] border border-[#E5E5E2] rounded-md text-[#141416] focus:border-[#1E3A5F] focus:bg-white transition-colors"
              />
            </div>

            <div>
              <label htmlFor="pol-notes" className="block text-xs font-medium text-[#5C5C63] mb-1.5">
                Additional policy details
              </label>
              <textarea
                id="pol-notes"
                rows={4}
                maxLength={800}
                disabled={isSaving}
                value={extraNotes}
                onChange={(e) => setExtraNotes(e.target.value)}
                placeholder="Optional authorised guidance on tags, exchanges, or refund eligibility."
                className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F7] border border-[#E5E5E2] rounded-md text-[#141416] focus:border-[#1E3A5F] focus:bg-white transition-colors resize-none"
              />
            </div>

            <div className="flex items-center justify-between gap-4 pt-2">
              <span className="text-xs font-medium text-[#1F4D3F]">
                {savedNotice ? "Policy saved." : ""}
              </span>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-[#141416] hover:bg-[#1E3A5F] rounded-md transition-colors cursor-pointer disabled:opacity-60"
              >
                {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                Save policy
              </button>
            </div>
          </form>
        ) : (
          <div className="bg-white border border-[#E5E5E2] rounded-lg p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#141416]">
              Staff access
            </h2>
            <p className="text-sm text-[#5C5C63] leading-relaxed">
              Store policies are managed centrally by Style Hub staff so every customer receives consistent, authorised answers.
            </p>
            {authReady && (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#141416] border border-[#E5E5E2] bg-[#F8F8F7] hover:bg-[#EFEEEA] rounded-md transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                Staff sign-in
              </button>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
