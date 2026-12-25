import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  ArrowRight,
  ArrowUp,
  AlertCircle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import type { ChatMessage, Product, StorePolicy } from "../types";
import { HERO_ATELIER_IMAGE } from "../data/defaultStore";
import {
  detectSensitiveInput,
  formatPrice,
  formatStockSummary,
  formatTimeShort,
} from "../utils/privacyGuard";
import { ImageWithFallback } from "./ImageWithFallback";

interface SupportDeskProps {
  messages: ChatMessage[];
  catalog: Product[];
  policy: StorePolicy;
  isSending: boolean;
  onSendMessage: (text: string) => void;
  onRetryLast: () => void;
  onOpenCatalog: () => void;
  onOpenEnquiries: () => void;
}

const STARTER_PROMPTS = [
  "Which t-shirts and shirts are in stock?",
  "Recommend something casual under ₹1,000",
  "Do you have Blue Denim Jeans in size 32?",
  "How do delivery and returns work?",
];

function renderInlineText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#141416]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedMessageContent({ content }: { content: string }) {
  const blocks = content.split(/\n{2,}/);
  return (
    <div className="space-y-2.5 text-[15px] leading-relaxed text-[#141416]">
      {blocks.map((block, bIdx) => {
        const lines = block.split("\n").filter((l) => l.trim() !== "");
        const isList = lines.length > 0 && lines.every((l) => /^[-*]\s+/.test(l.trim()));
        if (isList) {
          return (
            <ul key={bIdx} className="space-y-1.5 pl-4 list-disc marker:text-[#7A7A82]">
              {lines.map((line, lIdx) => (
                <li key={lIdx}>{renderInlineText(line.trim().replace(/^[-*]\s+/, ""))}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={bIdx} className="whitespace-pre-line">
            {renderInlineText(block)}
          </p>
        );
      })}
    </div>
  );
}

export function SupportDesk({
  messages,
  catalog,
  policy,
  isSending,
  onSendMessage,
  onRetryLast,
  onOpenCatalog,
  onOpenEnquiries,
}: SupportDeskProps) {
  const [input, setInput] = useState("");
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const privacyWarning = input.trim().length > 0 ? detectSensitiveInput(input) : null;
  const featuredItems = catalog.slice(0, 3);
  const showStarters = messages.length <= 1 && !isSending;

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isSending]);

  const submitCurrent = () => {
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    onSendMessage(trimmed);
    setInput("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitCurrent();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submitCurrent();
    }
  };

  const handleResizeInput = (val: string) => {
    setInput(val);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 140)}px`;
    }
  };

  return (
    <main className="max-w-[1380px] mx-auto px-5 sm:px-8 py-6 lg:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-6 lg:gap-8 items-stretch lg:min-h-[calc(100vh-8rem)]">
        {/* Primary Dominant Anchor: Customer Support Conversation */}
        <section
          aria-label="Customer support conversation"
          className="flex flex-col bg-white border border-[#E5E5E2] rounded-lg overflow-hidden min-h-[560px] lg:max-h-[calc(100vh-8rem)]"
        >
          <div className="px-6 py-4 border-b border-[#E5E5E2] flex items-center justify-between gap-4 shrink-0">
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#141416] tracking-tight">
                Customer Support
              </h1>
              <p className="text-xs text-[#5C5C63] mt-0.5">
                {policy.supportHours} · Verified catalog pricing &amp; store policies
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onSendMessage(
                  "I have a complicated issue and would like to speak with a human representative."
                )
              }
              disabled={isSending}
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#1E3A5F] hover:text-[#141416] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <UserCheck className="w-3.5 h-3.5" />
              Escalate to representative
            </button>
          </div>

          <div className="flex-1 overflow-y-auto quiet-scroll px-5 sm:px-7 py-6 space-y-6">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`animate-message-in flex flex-col ${
                    isUser ? "items-end" : "items-start"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1.5 text-xs text-[#7A7A82]">
                    <span className="font-medium text-[#5C5C63]">
                      {isUser ? "You" : "Style Hub Support"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatTimeShort(msg.timestamp)}</span>
                  </div>

                  {isUser ? (
                    <div className="max-w-[82%] sm:max-w-[70%] bg-[#141416] text-white px-4 py-3 rounded-lg rounded-tr-sm text-[15px] leading-relaxed whitespace-pre-line">
                      {msg.content}
                    </div>
                  ) : msg.isError ? (
                    <div className="max-w-[92%] sm:max-w-[80%] border border-[#8B2635]/25 bg-[#8B2635]/5 rounded-lg px-4 py-3 space-y-2">
                      <div className="flex items-start gap-2.5 text-sm text-[#8B2635]">
                        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                        <span>{msg.content}</span>
                      </div>
                      <button
                        type="button"
                        onClick={onRetryLast}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#141416] hover:text-[#1E3A5F] transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Try again
                      </button>
                    </div>
                  ) : (
                    <div className="max-w-[92%] sm:max-w-[82%] space-y-3">
                      {msg.privacyBlocked && (
                        <div className="flex items-center gap-2 text-xs font-medium text-[#1E3A5F]">
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          <span>Privacy safeguard active</span>
                        </div>
                      )}

                      <FormattedMessageContent content={msg.content} />

                      {/* Inline verified tool outputs */}
                      {msg.toolActions && msg.toolActions.length > 0 && (
                        <div className="space-y-3 pt-1">
                          {msg.toolActions.map((action, idx) => {
                            if (
                              action.type === "product_lookup" &&
                              action.products &&
                              action.products.length > 0
                            ) {
                              return (
                                <div
                                  key={`prod-${idx}`}
                                  className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                                >
                                  {action.products.map((prod) => (
                                    <div
                                      key={prod.id}
                                      className="flex gap-3 p-2.5 bg-[#F8F8F7] border border-[#E5E5E2] rounded-md items-center"
                                    >
                                      <div className="w-12 h-16 shrink-0 bg-[#F4F4F2] rounded overflow-hidden">
                                        <ImageWithFallback
                                          src={prod.image}
                                          alt={prod.name}
                                          fallbackTitle={prod.name}
                                          className={
                                            prod.imageCrop === "softbox-trim"
                                              ? "w-full h-full object-cover object-bottom scale-[1.14]"
                                              : "w-full h-full object-cover"
                                          }
                                        />
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <p className="text-sm font-semibold text-[#141416] truncate">
                                          {prod.name}
                                        </p>
                                        <p className="text-xs font-mono tabular-nums text-[#141416] mt-0.5">
                                          {formatPrice(prod.price, prod.currency)}
                                        </p>
                                        <p
                                          className={`text-xs mt-0.5 tabular-nums ${
                                            prod.stockStatus === "in_stock"
                                              ? "text-[#1F4D3F]"
                                              : prod.stockStatus === "low_stock"
                                                ? "text-[#8A5316]"
                                                : "text-[#8B2635]"
                                          }`}
                                        >
                                          {formatStockSummary(prod.stockStatus, prod.stockQuantity)}
                                          {prod.sizes.length > 0
                                            ? ` · ${prod.sizes.join(", ")}`
                                            : ""}
                                        </p>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              );
                            }

                            if (
                              (action.type === "enquiry" || action.type === "escalation") &&
                              action.record
                            ) {
                              const isEscalation = action.type === "escalation";
                              return (
                                <div
                                  key={`rec-${idx}`}
                                  className="border border-[#E5E5E2] bg-[#F8F8F7] rounded-md p-3.5 space-y-1.5"
                                >
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-2 text-xs font-semibold text-[#141416]">
                                      {isEscalation ? (
                                        <UserCheck className="w-4 h-4 text-[#1E3A5F]" />
                                      ) : (
                                        <CheckCircle2 className="w-4 h-4 text-[#1F4D3F]" />
                                      )}
                                      <span>
                                        {isEscalation
                                          ? "Escalated to human representative"
                                          : "Customer enquiry recorded"}
                                      </span>
                                    </div>
                                    <span className="font-mono text-xs tabular-nums text-[#5C5C63]">
                                      {action.record.referenceId}
                                    </span>
                                  </div>
                                  <p className="text-xs text-[#5C5C63] leading-relaxed">
                                    {action.record.customerName} · {action.record.contact}
                                    {action.record.orderReference
                                      ? ` · Order ${action.record.orderReference}`
                                      : ""}
                                  </p>
                                  <p className="text-xs text-[#141416]">{action.record.summary}</p>
                                  <button
                                    type="button"
                                    onClick={onOpenEnquiries}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A5F] hover:text-[#141416] pt-0.5 cursor-pointer"
                                  >
                                    View in Enquiries
                                    <ArrowRight className="w-3 h-3" />
                                  </button>
                                </div>
                              );
                            }

                            return null;
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {isSending && (
              <div
                role="status"
                aria-live="polite"
                className="flex flex-col items-start animate-message-in"
              >
                <div className="text-xs text-[#7A7A82] mb-1.5">Style Hub Support</div>
                <div className="inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-[#F8F8F7] border border-[#E5E5E2] text-sm text-[#5C5C63]">
                  <span className="inline-flex items-center gap-1" aria-hidden="true">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#5C5C63] animate-pulse" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#5C5C63] animate-pulse [animation-delay:150ms]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#5C5C63] animate-pulse [animation-delay:300ms]" />
                  </span>
                  <span>Checking catalogue &amp; drafting reply…</span>
                </div>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Starter quick prompts shown cleanly before first customer message */}
          {showStarters && (
            <div className="px-5 sm:px-7 pb-3 shrink-0">
              <div className="flex flex-wrap gap-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => onSendMessage(prompt)}
                    className="px-3 py-1.5 text-xs font-medium text-[#5C5C63] hover:text-[#141416] bg-[#F8F8F7] hover:bg-[#F4F4F2] border border-[#E5E5E2] rounded-md transition-colors text-left cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Composer */}
          <form
            onSubmit={handleSubmit}
            className="border-t border-[#E5E5E2] bg-white px-5 sm:px-7 py-4 shrink-0 space-y-2"
          >
            {privacyWarning && (
              <div className="flex items-start gap-2 text-xs text-[#8B2635] bg-[#8B2635]/6 px-3 py-2 rounded-md">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{privacyWarning}</span>
              </div>
            )}

            <div className="flex items-end gap-3">
              <label htmlFor="support-message-input" className="sr-only">
                Ask Style Hub Support
              </label>
              <textarea
                ref={textareaRef}
                id="support-message-input"
                rows={1}
                maxLength={1500}
                value={input}
                onChange={(e) => handleResizeInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask about a product, delivery, returns, or share an enquiry…"
                disabled={isSending}
                className="flex-1 resize-none bg-[#F8F8F7] border border-[#E5E5E2] focus:border-[#1E3A5F] focus:bg-white rounded-md px-3.5 py-2.5 text-sm text-[#141416] placeholder:text-[#7A7A82] transition-colors disabled:opacity-60 leading-relaxed"
              />
              <button
                type="submit"
                disabled={!input.trim() || isSending}
                aria-label={isSending ? "Generating response" : "Send message"}
                className="inline-flex items-center justify-center w-10 h-10 shrink-0 rounded-md bg-[#141416] hover:bg-[#1E3A5F] text-white transition-colors disabled:opacity-40 disabled:hover:bg-[#141416] cursor-pointer disabled:cursor-not-allowed"
              >
                {isSending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowUp className="w-4 h-4" />
                )}
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 text-[11px] text-[#7A7A82]">
              <span>Never share passwords, OTPs, or payment card details.</span>
              <span className="hidden sm:inline whitespace-nowrap tabular-nums">
                {input.length > 1200 ? `${input.length}/1500` : "Press Enter to send"}
              </span>
            </div>
          </form>
        </section>

        {/* Right Editorial Reference Column */}
        <aside className="flex flex-col gap-6">
          <div className="bg-white border border-[#E5E5E2] rounded-lg overflow-hidden">
            <div className="aspect-[16/9] w-full bg-[#F4F4F2] overflow-hidden">
              <ImageWithFallback
                src={HERO_ATELIER_IMAGE}
                alt="Style Hub minimalist clothing boutique interior"
                fallbackTitle="Style Hub"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 space-y-3.5">
              <h2 className="font-display text-lg font-semibold text-[#141416]">
                Store information
              </h2>
              <dl className="divide-y divide-[#E5E5E2] text-sm">
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#5C5C63]">Delivery</dt>
                  <dd className="text-[#141416] font-medium text-right">{policy.delivery}</dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#5C5C63]">Returns</dt>
                  <dd className="text-[#141416] font-medium text-right max-w-[200px]">
                    {policy.returns}
                  </dd>
                </div>
                <div className="pt-2.5 flex justify-between gap-4">
                  <dt className="text-[#5C5C63]">Support</dt>
                  <dd className="text-[#141416] font-medium text-right">{policy.supportHours}</dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="bg-white border border-[#E5E5E2] rounded-lg p-5 flex-1 flex flex-col">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="font-display text-lg font-semibold text-[#141416]">
                Quick product check
              </h2>
              <button
                type="button"
                onClick={onOpenCatalog}
                className="text-xs font-medium text-[#1E3A5F] hover:text-[#141416] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                All ({catalog.length})
              </button>
            </div>

            {featuredItems.length === 0 ? (
              <p className="text-sm text-[#5C5C63] leading-relaxed">
                No products are currently supplied. Any product price or stock question will honestly be reported as unavailable.
              </p>
            ) : (
              <div className="divide-y divide-[#E5E5E2]">
                {featuredItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={isSending}
                    onClick={() =>
                      onSendMessage(
                        `Tell me the price, available sizes, and stock status for the ${item.name}.`
                      )
                    }
                    className="w-full py-3 first:pt-0 last:pb-0 flex items-center gap-3.5 text-left group cursor-pointer disabled:opacity-50"
                  >
                    <div className="w-12 h-16 bg-[#F4F4F2] rounded overflow-hidden shrink-0">
                      <ImageWithFallback
                        src={item.image}
                        alt={item.name}
                        fallbackTitle={item.name}
                        className={
                          item.imageCrop === "softbox-trim"
                            ? "w-full h-full object-cover object-bottom scale-[1.14]"
                            : "w-full h-full object-cover"
                        }
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[#141416] group-hover:text-[#1E3A5F] transition-colors truncate">
                        {item.name}
                      </p>
                      <p className="text-xs text-[#5C5C63] mt-0.5 tabular-nums font-mono">
                        {formatPrice(item.price, item.currency)}
                      </p>
                      <p
                        className={`text-xs mt-0.5 tabular-nums ${
                          item.stockStatus === "in_stock"
                            ? "text-[#1F4D3F]"
                            : item.stockStatus === "low_stock"
                              ? "text-[#8A5316]"
                              : "text-[#8B2635]"
                        }`}
                      >
                        {formatStockSummary(item.stockStatus, item.stockQuantity)}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#7A7A82] group-hover:text-[#141416] transition-transform group-hover:translate-x-0.5 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
